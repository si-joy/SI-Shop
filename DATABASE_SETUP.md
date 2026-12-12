# SI Shop fresh database setup

Use the new empty SI Shop Neon database only. Stop the backend before updating files. Preserve your existing `.env.server` and `.env.local` privately; do not overwrite them with templates. This release is not a migration of an existing Lumiso database.

1. Run `npm ci` if dependencies are not already installed.
2. Confirm DATABASE_URL and SESSION_SECRET in `.env.server`.
3. Run `npm run db:init`. This runs 000 through 010, in sequence, recording successful migrations. Retry after fixing a reported error; completed files are skipped.
4. In PowerShell:

```powershell
$email = Read-Host "Enter admin email"
$password = Read-Host "Enter admin password" -AsSecureString
@{ email = $email; password = [System.Net.NetworkCredential]::new("", $password).Password } | ConvertTo-Json -Compress | npm run --silent admin:create
Remove-Variable password
```

5. Run `npm start` and, in another terminal, `npm run dev`. Open http://localhost:5173/admin/login.
6. Add your own products and configure integration settings. Do not run the legacy product importer unless you have reviewed and are authorized to use the catalog and images it references.

## Verification and limitations
The six base tables were reconstructed from backend queries, session configuration and existing migrations. All ten original incremental migrations are included, with brand-prefixed references synchronized. Existing API routes and business logic are retained. The migration runner rejects legacy brand-prefixed tables to reduce accidental use of the old database. Generic names such as products and orders are intentionally retained. JavaScript syntax checks passed for all server scripts. PostgreSQL execution, live Neon connectivity, browser checks and production build were not performed in this environment. The reconstructed schema is not an exact export of the old database: original constraints, triggers, defaults and indexes not represented in source code cannot be recovered. Test admin login, products, checkout, order updates, stock, customer accounts and finance before production. Original incremental migrations include default courier pricing; review it before live use.
