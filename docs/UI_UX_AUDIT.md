# SI Shop UI and UX audit

Baseline revision: 62b06e08a9df6c2b67ef9d908782634a0870cb93. Frontend rollback snapshot: C:\Users\SI Joy\AppData\Local\Temp\si-shop-ui-baseline-7666d5f0-52bd-427e-aed1-6a384ec30805.
Baseline production build and lint pass with warnings. Existing server and root-level edits predate this work.

## Shared findings

- The stylesheet defines the palette twice and misses dark hover, focus and selected variants.
- Search suppresses focus outlines. Shared overlays need keyboard containment and focus restoration.
- Three mobile admin rulesets compete over density and hide page headings. Tables already expose mobile labels.
- Preserve image artwork, invoice print colors, signed uploads and rich content sanitization.

## Routes and review targets

| Route | Review target |
| --- | --- |
| / | Hero, benefits, product grids, help and footer |
| /shop | Search, sort, result count, grid and empty state |
| /shop?q=… | URL search, reset and long input |
| /product/:slug | Gallery, quantity, actions, rich content and related items |
| /products/:slug | Legacy URL alias for product details |
| /checkout | Address, delivery, payment, validation, totals and confirmation |
| /about | Story, artwork and responsive content |
| /account | Customer authentication, profile and order states |
| /order/:id/invoice | Screen and printed invoice |
| /admin/login | Admin login and validation |
| /admin | Shell, KPI cards and charts |
| /admin/products | Filters, product rows and status |
| /admin/products/new | Fields, image uploads and editor |
| /admin/products/:id/edit | Existing images, fields and editor |
| /admin/orders | Filters, table and status |
| /admin/orders/new | Order lines, customer details and totals |
| /admin/orders/:id | Details, courier controls and dialogs |
| /admin/orders/:id/invoice | Screen and printed invoice |
| /admin/customers | Listing, accounts and dialogs |
| /admin/inventory | Stock table and adjustments |
| /admin/purchases | Purchases and line-item forms |
| /admin/suppliers | Listing and supplier dialogs |
| /admin/expenses | Filters, totals and forms |
| /admin/reports | Date filters, charts and tables |
| /admin/loans | Lists, status and loan forms |
| /admin/loans/:id | Loan details and repayments |
| /admin/settings | Configuration and delivery forms |
| /admin/cards | Printable cards |
| Unknown paths | Router fallback |

The cart is a global drawer. The router exposes no standalone wishlist, category, tracking or password-reset page.
