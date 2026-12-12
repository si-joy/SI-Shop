# Deploy SI Shop to Vercel

1. Import the repository with the project root set to the folder containing package.json and vercel.json. Include api, server, shared, src and public in the deployment. Use the Vite preset, npm ci, npm run build and the dist output directory.
2. Set DATABASE_URL to the SI Shop PostgreSQL connection used by the existing catalog. Set a persistent SESSION_SECRET of at least 32 characters. Set FRONTEND_URL to the exact public HTTPS origin for this environment. Preview deployments need their own matching origin for login and checkout.
3. Leave VITE_API_URL empty for a single-domain deployment. Configure server-only credentials from .env.example in Vercel Environment Variables for the integrations you use. GEMINI_API_KEY enables AI replies. Configure Cloudinary for uploads, Steadfast for courier booking, and email or Meta credentials if enabled. Only public storefront settings use the VITE_ prefix.
4. Apply pending database migrations using npm run migrate against the intended database before rollout. Existing SI Shop data and admin accounts carry over when using the same database. A fresh database also needs an admin account as described in DATABASE_SETUP.md.
5. Deploy and visit /api/health, then check the live catalog, a direct product URL, admin login and logout, and a chatbot reply. Verify a test checkout against a test database before enabling real order traffic. Test courier and email integrations using the intended environment.

Vercel invokes the Express entry in api/index.js. The frontend and API share the deployment origin. The SQL migrations used by request handlers are included with the function.

Run npm test, npm run lint and npm run build locally. npm run test:ui runs browser checks with fixture data using Edge on Windows or a Chromium executable supplied through SI_SHOP_BROWSER.
