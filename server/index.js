import { registerImageCompression } from "./image-compression.js";
import { registerMetaRoutes } from "./meta-capi.js";
import { registerSteadfastRoutes } from "./steadfast-routes.js";
import { registerSteadfastWebhookRoutes } from "./steadfast-webhook-routes.js";
import { registerCloudinaryRoutes } from "./cloudinary-routes.js";
import { registerStoreOrderRoutes } from "./store-orders-routes.js";
import express from "express";
import { registerCheckoutRoutes } from "./checkout-routes.js";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import bcrypt from "bcryptjs";
import { neon } from "@neondatabase/serverless";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { registerChatbotRoutes } from "./chatbot-routes.js";
import { registerAdminProductRoutes } from "./admin-products-routes.js";
import { registerInventoryRoutes } from "./inventory-routes.js";
import { registerLoanRoutes } from "./loan-routes.js";
import { registerDeliveryOptionRoutes } from "./delivery-options-routes.js";
import { registerBackupRoutes } from "./backup-routes.js";
import { registerFinanceRoutes } from "./finance-routes.js";
import { registerCustomerRoutes } from "./customer-routes.js";
import { registerAccountRoutes } from "./account-routes.js";
import { registerSettingsRoutes } from "./settings-routes.js";

// LOAD ENVIRONMENT VARIABLES
dotenv.config({ path: ".env.server" });
const app = express();

const PORT = Number(process.env.PORT || 3001);

const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;

const FRONTEND_URL = (
  process.env.FRONTEND_URL ||
  "http://localhost:5173"
).replace(/\/+$/, "");

const isProduction =
  process.env.NODE_ENV === "production";

// www domain → configured canonical domain (one address, so logins and orders work)
const FRONTEND_HOST = new URL(FRONTEND_URL).host;

app.use((req, res, next) => {
  if (isProduction && req.headers.host === `www.${FRONTEND_HOST}`) {
    return res.redirect(301, `${FRONTEND_URL}${req.originalUrl}`);
  }

  next();
});

// CHECK REQUIRED CONFIGURATION
if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is missing");
}

if (
  !SESSION_SECRET ||
  SESSION_SECRET.length < 32
) {
  throw new Error(
    "SESSION_SECRET is missing or too short"
  );
}

if (isProduction && !process.env.FRONTEND_URL) {
  throw new Error(
    "FRONTEND_URL is required in production"
  );
}

// NEON DATABASE CONNECTION
const sql = neon(DATABASE_URL);

const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: 5,
});

app.locals.dbPool = pool;

pool.on("error", (error) => {
  console.error(
    "Database pool error:",
    error.message
  );
});

const PgSession = connectPgSimple(session);

// SECURITY
app.disable("x-powered-by");

// Production platforms commonly terminate HTTPS at a reverse proxy.
// Trust only the immediate proxy hop so secure session cookies work correctly.
if (isProduction) {
  app.set("trust proxy", 1);
}

// Content Security Policy: allows product images (Cloudinary / any https),
// Google Fonts and direct Cloudinary uploads from the admin panel.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "https://api.cloudinary.com", "https://www.facebook.com", "https://connect.facebook.net"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        scriptSrc: ["'self'", "https://connect.facebook.net"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
  })
);

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
  })
);


app.use(
  express.json({
    limit: "100kb",
    verify: (req, res, buffer) => {
      req.rawBody = Buffer.from(buffer);
    },
  })
);


// BLOCK UNAUTHORIZED CROSS-ORIGIN REQUESTS
app.use((req, res, next) => {
  const protectedMethods = [
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ];

  if (protectedMethods.includes(req.method)) {
    const origin = req.headers.origin;

    if (origin && origin !== FRONTEND_URL) {
      return res.status(403).json({
        success: false,
        message: "Origin not allowed",
      });
    }
  }

  next();
});

// SECURE ADMIN SESSION
app.use(
  session({
    name: "si-shop.sid",

    secret: SESSION_SECRET,

    resave: false,
    saveUninitialized: false,
    rolling: true,

    store: new PgSession({
      pool,
      schemaName: "public",
      tableName: "si_shop_sessions",
      createTableIfMissing: false,
      // Clear expired logins every 12 hours, not every 15 minutes:
      // each cleanup wakes the Neon database, which uses free compute hours.
      pruneSessionInterval: 60 * 60 * 12,
    }),

    cookie: {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    },
  })
);

// ADMIN LOGIN RATE LIMIT
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many login attempts. Try again later.",
  },
});

// VERIFY ADMIN SESSION
async function requireAdmin(req, res, next) {
  try {
    if (!req.session?.adminId) {
      return res.status(401).json({
        success: false,
        message: "Login required",
      });
    }

    const accounts = await sql`
      SELECT
        id,
        email,
        is_active
      FROM public.si_shop_admin_accounts
      WHERE id = ${req.session.adminId}
      LIMIT 1
    `;

    const admin = accounts[0];

    if (!admin || !admin.is_active) {
      return res.status(403).json({
        success: false,
        message: "Admin access denied",
      });
    }

    req.admin = admin;

    next();
  } catch (error) {
    next(error);
  }
}

// HEALTH CHECK
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "SI Shop Backend Running",
  });
});

// NEON DATABASE CHECK
app.get(
  "/api/db-check",
  async (req, res, next) => {
    try {
      const result = await sql`
        SELECT COUNT(*)::int AS total_products
        FROM public.products
      `;

      res.json({
        success: true,
        database: "Neon PostgreSQL",
        totalProducts:
          result[0].total_products,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ADMIN LOGIN
app.post(
  "/api/admin/login",
  loginLimiter,
  async (req, res, next) => {
    try {
      const email = String(
        req.body?.email || ""
      )
        .trim()
        .toLowerCase();

      const password = req.body?.password;

      if (
        !email ||
        typeof password !== "string" ||
        password.length > 1024
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid email and password required",
        });
      }

      const accounts = await sql`
        SELECT
          id,
          email,
          password_hash,
          is_active
        FROM public.si_shop_admin_accounts
        WHERE email = ${email}
        LIMIT 1
      `;

      const admin = accounts[0];

      if (!admin || !admin.is_active) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      const passwordValid =
        await bcrypt.compare(
          password,
          admin.password_hash
        );

      if (!passwordValid) {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      // CREATE NEW SECURE SESSION
      req.session.regenerate((error) => {
        if (error) {
          return next(error);
        }

        req.session.adminId = admin.id;

        req.session.save((saveError) => {
          if (saveError) {
            return next(saveError);
          }

          res.json({
            success: true,
            message: "Login successful",
            admin: {
              id: admin.id,
              email: admin.email,
            },
          });
        });
      });
    } catch (error) {
      next(error);
    }
  }
);

// CHECK CURRENT ADMIN SESSION
app.get(
  "/api/admin/me",
  requireAdmin,
  (req, res) => {
    res.json({
      success: true,
      admin: {
        id: req.admin.id,
        email: req.admin.email,
      },
    });
  }
);

// PROTECTED DASHBOARD CHECK
app.get(
  "/api/admin/dashboard-check",
  requireAdmin,
  (req, res) => {
    res.json({
      success: true,
      message:
        "Admin authorization working",
    });
  }
);

// ADMIN LOGOUT
app.post(
  "/api/admin/logout",
  (req, res, next) => {
    req.session.destroy((error) => {
      if (error) {
        return next(error);
      }

      res.clearCookie("si-shop.sid", {
        path: "/",
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
      });

      res.json({
        success: true,
        message: "Logged out",
      });
    });
  }
);

// NEON PRODUCTS API
// GET, POST, PUT AND DELETE ROUTES
registerAdminProductRoutes(
  app,
  sql,
  requireAdmin
);
registerImageCompression(app, pool, requireAdmin);
// CLOUDINARY SECURE IMAGE UPLOAD API
registerCloudinaryRoutes(
  app,
  requireAdmin
);
// STEADFAST COURIER API
registerSteadfastRoutes(
  app,
  pool,
  requireAdmin
);
// STEADFAST WEBHOOK API
registerSteadfastWebhookRoutes(app, pool);

console.log("Steadfast Webhook Routes: Registered");
console.log(
  "Steadfast Courier Routes: Registered"
);
registerStoreOrderRoutes(
  app,
  sql,
  requireAdmin
);

// CUSTOMER CHECKOUT API
registerCheckoutRoutes(app, pool);

// INVENTORY, PURCHASE & SUPPLIER API
registerInventoryRoutes(app, pool, requireAdmin);

// PERSONAL LOANS
registerLoanRoutes(app, pool, requireAdmin);

// SELF DELIVERY + PARCEL REDIRECT
registerDeliveryOptionRoutes(app, pool, requireAdmin);

// DATABASE BACKUP DOWNLOAD
registerBackupRoutes(app, pool, requireAdmin);

// EXPENSES, AD COSTS & PROFIT REPORT API
registerFinanceRoutes(app, pool, requireAdmin);

// CUSTOMER MANAGEMENT API
registerCustomerRoutes(app, pool, requireAdmin);

// CUSTOMER ACCOUNTS (login + my orders)
registerAccountRoutes(app, pool, requireAdmin);

// SETTINGS API (thank you card)
registerSettingsRoutes(app, pool, requireAdmin);
registerChatbotRoutes(app, pool, requireAdmin);

// META PIXEL + CONVERSIONS API
registerMetaRoutes(app, pool, requireAdmin);

// SERVE THE BUILT WEBSITE (after `npm run build`)
// One server runs both the website and the API in production.
const distPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "dist"
);

if (!process.env.VERCEL && existsSync(path.join(distPath, "index.html"))) {
  app.use(
    express.static(distPath, {
      index: false,
      maxAge: isProduction ? "7d" : 0,
      setHeaders: (res, filePath) => {
        // index.html must never be cached, so updates appear immediately
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache");
        }
      },
    })
  );

  // Every non-API page (/, /shop, /admin/orders ...) loads the React app
  app.get(/^\/(?!api\/).*/, (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(distPath, "index.html"));
  });

  console.log("Website: serving built files from /dist");
}

// 404 RESPONSE
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

// GLOBAL ERROR HANDLER
app.use((error, req, res, next) => {
  console.error(
    "Backend error:",
    error.message
  );

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

// START SI SHOP BACKEND
// On Vercel the app runs as a serverless function (api/index.js),
// so it must not open its own port there.
export default app;

if (!process.env.VERCEL) app.listen(
  PORT,
  process.env.HOST || "0.0.0.0",
  () => {
    console.log(
      `SI Shop Backend: http://localhost:${PORT}`
    );

    console.log(
      "Neon Database: Connected configuration"
    );

    console.log(
      "Admin Authentication: Enabled"
    );

    console.log(
      "Admin Products API: Registered"
    );
  }
);
