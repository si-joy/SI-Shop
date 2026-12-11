// META PIXEL + CONVERSIONS API
// The browser Pixel and this server send the same events with the same
// event_id, so Meta counts each one once (deduplication) while still getting
// the event when an ad blocker or iOS stops the browser Pixel.
//
// Hostinger environment variables:
//   META_PIXEL_ID          Pixel / dataset ID from Events Manager
//   META_CAPI_TOKEN        Conversions API access token (secret)
//   META_TEST_EVENT_CODE   optional, only while testing in Events Manager
import crypto from "node:crypto";

const GRAPH_VERSION = "v25.0";
const ALLOWED_BROWSER_EVENTS = new Set([
  "PageView",
  "ViewContent",
  "AddToCart",
  "InitiateCheckout",
  "Search",
]);

export function metaPixelId() {
  const id = String(process.env.META_PIXEL_ID || "").trim();
  return /^\d{5,20}$/.test(id) ? id : null;
}

function sha256(value) {
  const clean = String(value ?? "").trim().toLowerCase();
  return clean ? crypto.createHash("sha256").update(clean).digest("hex") : undefined;
}

// 01XXXXXXXXX → 8801XXXXXXXXX
export function normalizePhone(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("01") && digits.length === 11) digits = `88${digits}`;
  return digits;
}

function readCookie(req, name) {
  const header = req.get("cookie") || "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function clientIp(req) {
  return String(req.ip || "").replace(/^::ffff:/, "") || undefined;
}

function compact(object) {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined && value !== null && value !== "")
  );
}

/**
 * person: { phone, name, city, state, zip } (plain text, hashed here)
 */
function buildUserData(req, person = {}) {
  const phone = normalizePhone(person.phone);
  // "Md", "Mst" etc. are titles, not first names
  const nameParts = String(person.name || "")
    .trim()
    .split(/\s+/)
    .filter((part) => part && !/^(md|mohd|mst|mosammat|mrs?|ms)\.?$/i.test(part));

  return compact({
    client_ip_address: clientIp(req),
    client_user_agent: req.get("user-agent") || undefined,
    fbp: readCookie(req, "_fbp"),
    fbc: readCookie(req, "_fbc"),
    ph: phone ? [sha256(phone)] : undefined,
    external_id: phone ? [sha256(phone)] : undefined,
    fn: nameParts[0] ? [sha256(nameParts[0])] : undefined,
    ln: nameParts.length > 1 ? [sha256(nameParts[nameParts.length - 1])] : undefined,
    ct: person.city ? [sha256(String(person.city).replace(/[^a-z]/gi, ""))] : undefined,
    st: person.state ? [sha256(String(person.state).replace(/[^a-z]/gi, ""))] : undefined,
    country: [sha256("bd")],
  });
}

// Last results, so the admin can check that Meta accepts our events
const recent = [];
function remember(events, ok, status, message) {
  for (const event of events) {
    recent.unshift({
      event: event.event_name,
      eventId: event.event_id,
      ok,
      status,
      message: message || "",
      test: Boolean(process.env.META_TEST_EVENT_CODE),
      at: new Date().toISOString(),
    });
  }
  recent.length = Math.min(recent.length, 30);
}

async function send(events) {
  const pixelId = metaPixelId();
  const token = process.env.META_CAPI_TOKEN;
  if (!pixelId || !token) return { skipped: true };

  const body = { data: events };
  if (process.env.META_TEST_EVENT_CODE) body.test_event_code = process.env.META_TEST_EVENT_CODE;

  try {
    const response = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      }
    );
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const message = json?.error?.error_user_msg || json?.error?.message || "";
      console.error("Meta CAPI error:", response.status, message);
      remember(events, false, response.status, message);
    } else {
      remember(events, true, response.status, `events_received: ${json?.events_received ?? "?"}`);
    }
  } catch (error) {
    console.error("Meta CAPI request failed:", error.message);
    remember(events, false, 0, error.message);
  }
  return { sent: true };
}

// Purchase, sent from the server right after an order is saved
export function sendPurchase(req, order) {
  if (!metaPixelId() || !process.env.META_CAPI_TOKEN) return;

  const origin = process.env.FRONTEND_URL || "http://localhost:5173";

  send([
    {
      event_name: "Purchase",
      event_time: Math.floor(Date.now() / 1000),
      event_id: `purchase-${order.id}`,
      action_source: "website",
      event_source_url: `${origin}/checkout`,
      user_data: buildUserData(req, {
        phone: order.phone,
        name: order.customerName,
        city: order.upazila,
        state: order.district,
      }),
      custom_data: {
        currency: "BDT",
        value: Number(order.total),
        order_id: order.id,
        content_type: "product",
        content_ids: order.items.map((item) => String(item.id)),
        contents: order.items.map((item) => ({
          id: String(item.id),
          quantity: Number(item.quantity),
          item_price: Number(item.price),
        })),
        num_items: order.items.reduce((sum, item) => sum + Number(item.quantity), 0),
      },
    },
  ]);
}

export function registerMetaRoutes(app, pool, requireAdmin) {
  // ADMIN: is the Conversions API set up and accepted by Meta?
  app.get("/api/admin/meta-status", requireAdmin, (req, res) => {
    res.json({
      success: true,
      pixelId: metaPixelId(),
      tokenSet: Boolean(process.env.META_CAPI_TOKEN),
      testMode: Boolean(process.env.META_TEST_EVENT_CODE),
      recent,
    });
  });

  // The storefront asks which Pixel to load (no rebuild needed to change it)
  app.get("/api/store/tracking-config", (req, res) => {
    res.set("Cache-Control", "public, max-age=300");
    res.json({ success: true, metaPixelId: metaPixelId() });
  });

  // Browser events copied to the Conversions API with the same event_id
  app.post("/api/store/track", async (req, res) => {
    res.status(204).end();

    if (!metaPixelId() || !process.env.META_CAPI_TOKEN) return;

    const body = req.body || {};
    const eventName = String(body.eventName || "");
    const eventId = String(body.eventId || "").slice(0, 100);
    if (!ALLOWED_BROWSER_EVENTS.has(eventName) || !eventId) return;

    const url = String(body.url || "").slice(0, 1000);
    const origin = process.env.FRONTEND_URL || "http://localhost:5173";
    try {
      const actual = new URL(url);
      const expected = new URL(origin);
      if (actual.origin !== expected.origin) return;
    } catch { return; }

    const data = body.customData && typeof body.customData === "object" ? body.customData : {};
    const ids = Array.isArray(data.content_ids) ? data.content_ids.slice(0, 30).map(String) : undefined;

    // A logged-in customer's phone makes the match much better
    let person = {};
    const phone = req.session?.accountPhone;
    if (phone) {
      try {
        const found = await pool.query(
          "SELECT name FROM public.customer_accounts WHERE phone = $1",
          [phone]
        );
        person = { phone, name: found.rows[0]?.name };
      } catch {
        person = { phone };
      }
    }

    send([
      {
        event_name: eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        event_source_url: url,
        user_data: buildUserData(req, person),
        custom_data: compact({
          currency: data.value != null ? "BDT" : undefined,
          value: Number.isFinite(Number(data.value)) && data.value != null ? Number(data.value) : undefined,
          content_type: ids ? "product" : undefined,
          content_ids: ids,
          content_name: data.content_name ? String(data.content_name).slice(0, 200) : undefined,
          num_items: Number.isFinite(Number(data.num_items)) ? Number(data.num_items) : undefined,
          search_string: data.search_string ? String(data.search_string).slice(0, 200) : undefined,
        }),
      },
    ]);
  });
}
