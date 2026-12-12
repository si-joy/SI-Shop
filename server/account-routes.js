import { getParcelTracking } from "./parcel-tracking.js";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import rateLimit from "express-rate-limit";

// CUSTOMER ACCOUNTS
// A customer opens an account by signing up, or by setting a password on the
// order-confirmed screen. They log in from any browser with phone + password.
//
// Nobody proves a phone number by typing it, so a new account first sees only
// its own orders (placed while logged in, or the order it was created from).
// It sees EVERY order of that number (Facebook, phone, older orders) once it
// is verified: when we confirm one of its orders on a call, or the admin sets
// its password.

const scrypt = promisify(scryptCallback);

const PHONE_REGEX = /^01[3-9][0-9]{8}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MIN_PASSWORD = 6;
const MAX_PASSWORD = 72;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored || "").split("$");

  if (scheme !== "scrypt" || !saltHex || !hashHex) {
    return false;
  }

  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function validPassword(password) {
  return (
    typeof password === "string" &&
    password.length >= MIN_PASSWORD &&
    password.length <= MAX_PASSWORD
  );
}

// Orders this browser placed with the account's phone belong to the account
// right away (the customer may have ordered before logging in).
async function claimBrowserOrders(pool, req, phone) {
  const customerId = req.session?.customerId;
  if (!customerId) return;

  await pool.query(
    `
    UPDATE public.orders o
    SET account_phone = $1
    FROM public.si_shop_customer_orders co
    WHERE co.order_id = o.id
      AND co.customer_id = $2
      AND o.phone = $1
      AND o.account_phone IS NULL
    `,
    [phone, customerId]
  );
}

// Change the session id on login (prevents session fixation)
// while keeping the browser's own orders (customerId) linked.
function signIn(req, phone) {
  const customerId = req.session.customerId;

  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);

      if (customerId) req.session.customerId = customerId;
      req.session.accountPhone = phone;

      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

export function registerAccountRoutes(app, pool, requireAdmin) {
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many attempts. Please try again in 15 minutes.",
    },
  });

  // WHO IS LOGGED IN
  app.get("/api/store/account/me", async (req, res) => {
    const phone = req.session?.accountPhone;

    if (!phone) {
      return res.json({ success: true, account: null });
    }

    try {
      const result = await pool.query(
        `SELECT phone, name, verified FROM public.customer_accounts WHERE phone = $1`,
        [phone]
      );

      if (!result.rowCount) {
        delete req.session.accountPhone;
        return res.json({ success: true, account: null });
      }

      // Last delivery address, so checkout can fill it in.
      // Only from orders this account may see (same rule as "My orders").
      const lastOrder = await pool.query(
        `
        SELECT o.district, o.upazila, o.address
        FROM public.orders o
        WHERE o.account_phone = $1
           OR (
             o.phone = $1
             AND EXISTS (
               SELECT 1 FROM public.customer_accounts a
               WHERE a.phone = $1 AND a.verified
             )
           )
        ORDER BY o.created_at DESC
        LIMIT 1
        `,
        [phone]
      );

      return res.json({
        success: true,
        account: { ...result.rows[0], lastAddress: lastOrder.rows[0] || null },
      });
    } catch (error) {
      console.error("Account me error:", error);
      return res.status(500).json({ success: false, message: "Could not load your account." });
    }
  });

  // DOES THE PHONE OF THIS (JUST PLACED) ORDER ALREADY HAVE AN ACCOUNT?
  app.get("/api/store/account/for-order/:orderId", async (req, res) => {
    const orderId = String(req.params.orderId || "");
    const customerId = req.session?.customerId;

    if (!UUID_REGEX.test(orderId) || !customerId) {
      return res.status(404).json({ success: false, message: "Order not found." });
    }

    try {
      const result = await pool.query(
        `
        SELECT o.phone, (a.phone IS NOT NULL) AS has_account
        FROM public.orders o
        JOIN public.si_shop_customer_orders co ON co.order_id = o.id
        LEFT JOIN public.customer_accounts a ON a.phone = o.phone
        WHERE o.id = $1 AND co.customer_id = $2
        LIMIT 1
        `,
        [orderId, customerId]
      );

      const row = result.rows[0];

      if (!row) {
        return res.status(404).json({ success: false, message: "Order not found." });
      }

      return res.json({
        success: true,
        hasAccount: row.has_account,
        loggedIn: req.session.accountPhone === row.phone,
      });
    } catch (error) {
      console.error("Account for-order error:", error);
      return res.status(500).json({ success: false, message: "Could not check the account." });
    }
  });

  // CREATE ACCOUNT FROM AN ORDER THIS BROWSER JUST PLACED
  app.post("/api/store/account/setup", loginLimiter, async (req, res) => {
    const orderId = String(req.body?.orderId || "");
    const password = req.body?.password;
    const customerId = req.session?.customerId;

    if (!UUID_REGEX.test(orderId) || !customerId) {
      return res.status(404).json({ success: false, message: "অর্ডার পাওয়া যায়নি।" });
    }

    if (!validPassword(password)) {
      return res.status(400).json({
        success: false,
        message: `পাসওয়ার্ড কমপক্ষে ${MIN_PASSWORD} অক্ষরের হতে হবে।`,
      });
    }

    try {
      const orderResult = await pool.query(
        `
        SELECT o.phone, o.customer_name
        FROM public.orders o
        JOIN public.si_shop_customer_orders co ON co.order_id = o.id
        WHERE o.id = $1 AND co.customer_id = $2
        LIMIT 1
        `,
        [orderId, customerId]
      );

      const order = orderResult.rows[0];

      if (!order) {
        return res.status(404).json({ success: false, message: "অর্ডার পাওয়া যায়নি।" });
      }

      const passwordHash = await hashPassword(password);

      const inserted = await pool.query(
        `
        INSERT INTO public.customer_accounts (phone, name, password_hash)
        VALUES ($1, $2, $3)
        ON CONFLICT (phone) DO NOTHING
        RETURNING phone, name, verified
        `,
        [order.phone, order.customer_name, passwordHash]
      );

      if (!inserted.rowCount) {
        return res.status(409).json({
          success: false,
          code: "ACCOUNT_EXISTS",
          message: "এই নম্বরে আগেই অ্যাকাউন্ট আছে। লগইন করে অর্ডার দেখুন।",
        });
      }

      // This order belongs to the new account from the start.
      await pool.query(
        `UPDATE public.orders SET account_phone = $2 WHERE id = $1`,
        [orderId, order.phone]
      );

      await signIn(req, order.phone);

      return res.status(201).json({ success: true, account: inserted.rows[0] });
    } catch (error) {
      console.error("Account setup error:", error);
      return res.status(500).json({ success: false, message: "অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।" });
    }
  });

  // SIGN UP (without an order)
  app.post("/api/store/account/signup", loginLimiter, async (req, res) => {
    const name = String(req.body?.name || "").trim();
    const phone = String(req.body?.phone || "").trim();
    const password = req.body?.password;

    if (name.length < 2 || name.length > 150) {
      return res.status(400).json({ success: false, message: "Please enter your name." });
    }

    if (!PHONE_REGEX.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Enter your 11-digit mobile number (01XXXXXXXXX).",
      });
    }

    if (!validPassword(password)) {
      return res.status(400).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD} characters.`,
      });
    }

    try {
      const passwordHash = await hashPassword(password);

      const inserted = await pool.query(
        `
        INSERT INTO public.customer_accounts (phone, name, password_hash)
        VALUES ($1, $2, $3)
        ON CONFLICT (phone) DO NOTHING
        RETURNING phone, name, verified
        `,
        [phone, name, passwordHash]
      );

      if (!inserted.rowCount) {
        return res.status(409).json({
          success: false,
          code: "ACCOUNT_EXISTS",
          message: "This number already has an account. Please log in.",
        });
      }

      await claimBrowserOrders(pool, req, phone);
      await signIn(req, phone);

      return res.status(201).json({ success: true, account: inserted.rows[0] });
    } catch (error) {
      console.error("Account signup error:", error);
      return res.status(500).json({ success: false, message: "Could not create the account. Please try again." });
    }
  });

  // LOGIN
  app.post("/api/store/account/login", loginLimiter, async (req, res) => {
    const phone = String(req.body?.phone || "").trim();
    const password = req.body?.password;
    const wrong = { success: false, message: "Phone number or password is incorrect." };

    if (!PHONE_REGEX.test(phone) || typeof password !== "string" || !password) {
      return res.status(400).json(wrong);
    }

    try {
      const result = await pool.query(
        `
        SELECT phone, name, verified, password_hash, failed_logins, locked_until
        FROM public.customer_accounts
        WHERE phone = $1
        `,
        [phone]
      );

      const account = result.rows[0];

      if (!account) {
        return res.status(401).json(wrong);
      }

      if (account.locked_until && new Date(account.locked_until) > new Date()) {
        return res.status(429).json({
          success: false,
          message: `Too many wrong passwords. Try again in ${LOCK_MINUTES} minutes.`,
        });
      }

      const ok = await verifyPassword(password, account.password_hash);

      if (!ok) {
        await pool.query(
          `
          UPDATE public.customer_accounts
          SET failed_logins = failed_logins + 1,
              locked_until = CASE
                WHEN failed_logins + 1 >= $2
                THEN now() + ($3 || ' minutes')::interval
                ELSE locked_until
              END
          WHERE phone = $1
          `,
          [phone, MAX_FAILED_LOGINS, String(LOCK_MINUTES)]
        );

        return res.status(401).json(wrong);
      }

      await pool.query(
        `
        UPDATE public.customer_accounts
        SET failed_logins = 0, locked_until = NULL, last_login_at = now()
        WHERE phone = $1
        `,
        [phone]
      );

      await claimBrowserOrders(pool, req, phone);
      await signIn(req, phone);

      return res.json({
        success: true,
        account: { phone: account.phone, name: account.name, verified: account.verified },
      });
    } catch (error) {
      console.error("Account login error:", error);
      return res.status(500).json({ success: false, message: "Could not log in. Please try again." });
    }
  });

  // LOGOUT (keeps the browser's own invoice access)
  app.post("/api/store/account/logout", (req, res) => {
    if (req.session) {
      delete req.session.accountPhone;
    }

    return res.json({ success: true });
  });

  // MY ORDERS
  app.get("/api/store/account/orders", async (req, res) => {
    const phone = req.session?.accountPhone;

    if (!phone) {
      return res.status(401).json({ success: false, message: "Please log in." });
    }

    try {
      const orders = await pool.query(
        `
        SELECT
          o.id, o.customer_name, o.district, o.upazila, o.address,
          o.subtotal, o.delivery_charge, COALESCE(o.discount, 0) AS discount, o.total,
          o.payment_status, o.status, o.created_at,
          CASE WHEN (to_jsonb(o) ->> 'redirected_from') IS NULL
            THEN o.steadfast_tracking_code END AS tracking_code,
          (o.courier_invoice IS NOT NULL AND o.steadfast_consignment_id IS NOT NULL) AS has_parcel,
          o.delivery_method,
          COALESCE(
            (
              SELECT json_agg(json_build_object(
                'name', i.product_name,
                'slug', i.product_slug,
                'price', i.price,
                'quantity', i.quantity,
                'image', p.image_url
              ) ORDER BY i.id)
              FROM public.order_items i
              LEFT JOIN public.products p ON p.id = i.product_id OR (i.product_id IS NULL AND p.slug = i.product_slug)
              WHERE i.order_id = o.id
            ),
            '[]'::json
          ) AS items,
          COALESCE(
            (
              SELECT json_agg(json_build_object(
                'status', h.to_status,
                'at', h.changed_at
              ) ORDER BY h.changed_at, h.id)
              FROM public.order_status_history h
              WHERE h.order_id = o.id AND h.to_status IS NOT NULL
            ),
            '[]'::json
          ) AS history
        FROM public.orders o
        WHERE o.account_phone = $1
           OR (
             o.phone = $1
             AND EXISTS (
               SELECT 1 FROM public.customer_accounts a
               WHERE a.phone = $1 AND a.verified
             )
           )
        ORDER BY o.created_at DESC
        LIMIT 100
        `,
        [phone]
      );

      const verified = await pool.query(
        `SELECT verified FROM public.customer_accounts WHERE phone = $1`,
        [phone]
      );

      return res.json({
        success: true,
        verified: verified.rows[0]?.verified === true,
        orders: orders.rows,
      });
    } catch (error) {
      console.error("Account orders error:", error);
      return res.status(500).json({ success: false, message: "Could not load your orders." });
    }
  });

  // PARCEL TRACKING STEPS (from Steadfast) for one of the account's orders
  app.get("/api/store/account/orders/:id/tracking", async (req, res) => {
    const phone = req.session?.accountPhone;

    if (!phone) {
      return res.status(401).json({ success: false, message: "Please log in." });
    }

    try {
      const found = await pool.query(
        `
        SELECT o.courier_invoice, o.created_at,
          (to_jsonb(o) ->> 'redirected_from') AS redirected_from
        FROM public.orders o
        WHERE o.id::text = $2
          AND o.steadfast_consignment_id IS NOT NULL
          AND (
            o.account_phone = $1
            OR (
              o.phone = $1
              AND EXISTS (
                SELECT 1 FROM public.customer_accounts a
                WHERE a.phone = $1 AND a.verified
              )
            )
          )
        `,
        [phone, String(req.params.id || "")]
      );

      if (!found.rows[0]) {
        return res.json({ success: true, steps: [], available: false });
      }

      const row = found.rows[0];
      const tracking = await getParcelTracking(row.courier_invoice);

      // A parcel another customer refused: show only what happened after it
      // was sent to this customer (never the first customer's steps).
      if (row.redirected_from) {
        const since = new Date(row.created_at).getTime();
        const timeOf = (value) => {
          const clean = String(value || "").trim().replace(" ", "T");
          if (!clean) return NaN;
          return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(clean) ? clean : `${clean}+06:00`);
        };
        tracking.steps = (tracking.steps || []).filter((step) => timeOf(step.at) >= since);
      }

      return res.json({ success: true, ...tracking });
    } catch (error) {
      console.error("Account tracking error:", error);
      return res.status(500).json({ success: false, message: "Could not load tracking." });
    }
  });

  // ADMIN: does this customer have an account?
  app.get("/api/admin/customers/:phone/account", requireAdmin, async (req, res) => {
    const phone = String(req.params.phone || "");

    try {
      const result = await pool.query(
        `SELECT created_at, last_login_at, verified FROM public.customer_accounts WHERE phone = $1`,
        [phone]
      );

      return res.json({ success: true, account: result.rows[0] || null });
    } catch (error) {
      console.error("Admin account lookup error:", error);
      return res.status(500).json({ success: false, message: "Could not load the account." });
    }
  });

  // ADMIN: set a new password for a customer who forgot theirs
  app.put("/api/admin/customers/:phone/password", requireAdmin, async (req, res) => {
    const phone = String(req.params.phone || "");
    const password = req.body?.password;

    if (!PHONE_REGEX.test(phone)) {
      return res.status(400).json({ success: false, message: "Invalid phone number." });
    }

    if (!validPassword(password)) {
      return res.status(400).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD} characters.`,
      });
    }

    try {
      const passwordHash = await hashPassword(password);

      // Creates the account if the customer never set one up.
      const nameResult = await pool.query(
        `SELECT customer_name FROM public.orders WHERE phone = $1 ORDER BY created_at DESC LIMIT 1`,
        [phone]
      );

      await pool.query(
        `
        INSERT INTO public.customer_accounts (phone, name, password_hash, verified)
        VALUES ($1, $2, $3, true)
        ON CONFLICT (phone) DO UPDATE SET
          password_hash = EXCLUDED.password_hash,
          verified = true,
          failed_logins = 0,
          locked_until = NULL,
          updated_at = now()
        `,
        [phone, nameResult.rows[0]?.customer_name || "", passwordHash]
      );

      return res.json({ success: true, message: "Password saved. Tell the customer their new password." });
    } catch (error) {
      console.error("Admin password reset error:", error);
      return res.status(500).json({ success: false, message: "Could not save the password." });
    }
  });
}
