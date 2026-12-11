# SI Shop

Independent React + Vite e-commerce storefront, Express backend, Neon PostgreSQL, Cloudinary and Steadfast integrations. Rebranded from the supplied Lumiso source. Original database identifiers and API paths are retained intentionally for compatibility.

## Local setup (VS Code / PowerShell)

1. Extract this ZIP, open the `SI-Shop` folder in VS Code, and use a Node version compatible with the project's existing Vite dependency.
2. Run `npm ci` (requires npm registry access).
3. Run `Copy-Item .env.example .env.server` and `Copy-Item .env.frontend.example .env.local`. Fill in **new SI Shop** credentials and contact information; never reuse production credentials from the old site. Use `NODE_ENV=development` and `FRONTEND_URL=http://localhost:5173` locally. The frontend can be opened without a database, but live catalog, orders, and login require the backend.
4. Create a separate PostgreSQL/Neon database using a **schema-only** export from the original database. The supplied SQL migrations assume existing base tables (including `orders`, `products`, and admin accounts), so an empty database alone is insufficient. If using a schema already containing all migrations, initialize the migration history appropriately with your database administrator; do not rerun data migrations blindly. Never copy customer records or order data without permission. Back up before any migration.
5. Run `npm run migrate` only against the confirmed separate, compatible database, then start the backend with `npm start` in one terminal. In a second terminal run `npm run dev`.
6. Open http://localhost:5173 (admin: http://localhost:5173/admin).
7. Run `npm run lint` and `npm run build` locally. See `REBRAND_REPORT.md` for the checks performed and their limits.

## Configuration

`VITE_STORE_PHONE`, `VITE_STORE_EMAIL`, `VITE_STORE_ADDRESS`, `VITE_STORE_FACEBOOK`, `VITE_STORE_WHATSAPP` belong in `.env.local`; they are public settings. Phone/WhatsApp links are hidden until configured. Use digits with country code for WhatsApp. Configure new Cloudinary, Steadfast, Meta and Resend credentials in `.env.server` as needed. Never set old contact details or tracking IDs by default. Configure `ORDER_NOTIFY_EMAIL` before sending order emails. If you use the original seed importer, inspect the seed JSON first: it includes original catalog data and external image links; it is not imported automatically.

For deployment use `npm run build` then `npm start`, `NODE_ENV=production`, the correct new `FRONTEND_URL`, strong session secret, a new database and new integration credentials. On production same-origin deployments leave `VITE_API_URL` blank. Do not deploy before test checkout, admin login, courier and notification verification.
