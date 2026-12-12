# SI Shop rebrand — implementation and verification

## Implemented
- New SI Shop monogram, wordmark, browser icons, metadata, typography and indigo/emerald palette.
- New responsive editorial hero with slide controls, swipe, pause, existing local product photos; no old promotional banners.
- Restyled navigation, product cards, catalog, checkout/detail surfaces, admin surfaces and sections; redesigned About, footer and contact callout. Original checkout and admin screen structure intentionally retained to minimize regression risk.
- Persistent light/dark preference, initial system preference, storefront/admin toggles, shared dark surface and text styling, reduced-motion and print styling.
- Original routes, data providers, product management, cart, orders, checkout, account authentication, inventory, purchases, suppliers, finance, loans, backups and courier integrations retained. No new wishlist or other unsupported modules added.
- Store contact details configurable, legacy contacts and Google verification removed, old notification recipient/domain defaults removed, SI Shop browser/session keys and upload folders isolated. Backend database identifiers intentionally unchanged. No production services contacted.

## Verified here
- TypeScript parser: 95 JavaScript/JSX source files, zero syntax diagnostics.
- Node syntax check: server, API and theme initialization scripts passed.
- PostCSS syntax parse: global CSS passed.
- npm ci failed because dependencies were unavailable in the local cache and registry installation did not complete. Consequently, Vite compilation, lint, browser rendering, accessibility/contrast audit and live end-to-end tests have NOT been verified. This is an implementation handoff, not a tested production release.

## Remaining setup
- Provide independent SI Shop database schema, admin credentials, contact values, domain and third-party credentials.
- Verify all pages in both themes, at mobile/desktop widths, and test checkout, authentication, inventory and courier against a non-production environment. Confirm invoice and thank-you-card print output. The shared theme styling is not a guarantee that every screen/state has been visually checked.
- Source database migrations are incremental and require base tables. No database export, database credentials or live database were supplied; no migrations or seed imports were executed. Existing catalog content may contain old branding; inspect it before importing. New hero uses existing product photos for illustration; replace if your new catalog differs.
- Old Git history, legacy founder assets, promotional banners and Google verification file excluded; new Git repository can be initialized independently.

## Database bootstrap update
The earlier missing-schema limitation is addressed by a reconstructed `000_base_schema.sql` and synchronized SI Shop table references. See DATABASE_SETUP.md for instructions and unverified items. No old database access is required. Live SQL execution remains unverified.
