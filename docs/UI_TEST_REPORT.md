# SI Shop UI test report

| Check | Result |
| --- | --- |
| Baseline lint and production build | Passed with warnings |
| Final lint | Passed. Existing React and server warnings remain |
| Final production build | Passed. Vite still reports the existing large-bundle warning |
| Theme initialization tests | Three passed. Covers system preference, saved preference and unavailable storage |
| Browser matrix | All 522 checks passed with zero page-level overflows and zero uncaught JavaScript exceptions |
| Git whitespace check | Passed for the frontend diff |
| Type checking | The project exposes JavaScript sources and no separate type-check script |

## Browser coverage

The browser suite runs the production bundle in headless Edge with loopback API fixtures and external host resolution blocked. The application uses its regular APIs during normal operation. The suite checks theme persistence and both switch directions, dark panel borders, desktop menu visibility, mobile menu Escape dismissal, cart focus restoration, catalog rendering and route-level overflow. It also verifies populated customer order history and focus entry in an admin supplier modal. The matrix covers 29 route cases, two themes, and widths of 320, 375, 390, 425, 768, 1024, 1280, 1440, and 1920 pixels. The browser harness logs route-level overflow details and uncaught JavaScript exceptions.

The suite writes screenshots for Home, Shop, Admin Overview and Add Product, in both themes at 390 and 1440 pixels. I reviewed representative desktop and phone screenshots. Baseline screenshots are unavailable.

Run from the project root with node --test tests/theme.test.mjs and node tests/ui-browser.mjs. The browser script builds into a temporary directory and accepts an optional SI_SHOP_BROWSER executable path.

## Verification limits

- Fixture routes cover layout and representative states. Populated production data, every conditional state, live authentication and a full keyboard or assistive-technology audit remain outside this run.
- Live checkout submission, courier dispatch, payment operations, and signed Cloudinary uploads require an isolated integration environment. No live operations were performed.
- External services and fonts are blocked in the isolated browser run. The suite records uncaught script exceptions, with no exhaustive external request or console audit.
- Browser verification used Edge. Safari, Firefox, physical devices and printer output remain unverified.
