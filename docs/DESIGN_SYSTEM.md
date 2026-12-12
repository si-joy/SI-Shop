# SI Shop design system

## Theme and color

The root tokens and Tailwind bindings live in src/index.css. The head script resolves the saved preference or the system preference before React mounts. The theme toggle updates the root so storefront, admin, and top-layer dialogs inherit the same palette.

| Use | Utilities |
| --- | --- |
| Page and panels | bg-background, bg-surface, bg-subtle, bg-raised |
| Interactive states | hover:bg-hover, bg-selected, active:bg-action-active |
| Primary action | bg-action, text-inverse, hover:bg-action-hover |
| Text and links | text-foreground, text-secondary, text-muted, text-brand |
| Dividers and fields | border-line, border-field |
| Feedback | text-success, text-warning, text-danger, text-info and corresponding soft surfaces |
| Loading and overlays | bg-skeleton, backdrop token and overlay shadow |

Reserve the fixed navy palette for inverted controls and artwork. Print output inherits the light palette independently of the screen theme. Use the related foreground and surface together when rendering a status, and include a text label.

## Layout and interaction

Inter and Hind Siliguri cover body text and Bengali. Plus Jakarta Sans is used for headings and prices, with tabular numerals for prices and admin tables. Use shared admin inputs and actions, PageHeader, Notice, StatCard and Modal. Native Dialog provides keyboard containment, Escape dismissal and focus restoration for the shared admin modal, cart and mobile admin navigation.

Keep scrolling within overlay content or wide data regions. Existing admin tables reflow into labeled rows on phones. Keep keyboard focus visible, use visible control labels or accessible names, and respect the reduced-motion media query.
