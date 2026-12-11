// META PIXEL (browser side)
// Every event goes to the Pixel and, with the same event ID, to our server,
// which forwards it to the Conversions API. Meta keeps one copy of each.
import { API_URL } from "./api";

let pixelId = null;
let loading = null;
let settled = false;
const queue = [];

function newEventId(name) {
  const random =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${name}-${random}`;
}

// Meta's standard loader, written as code instead of an inline script
function installPixel(id, userData) {
  if (window.fbq) return;
  const fbq = function (...args) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  };
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  // We send PageView ourselves on every route change, so stop the Pixel
  // from adding a second one when the URL changes.
  window.fbq.disablePushState = true;
  // init only once: a second init makes the Pixel send every event twice
  window.fbq("init", id, userData || undefined);
}

// Advanced matching: tell the Pixel who the customer is.
// The Pixel hashes these values in the browser before sending them.
function matchData({ phone, name, district } = {}) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("01") && digits.length === 11) digits = `88${digits}`;
  const parts = String(name || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part && !/^(md|mohd|mst|mosammat|mrs?|ms)\.?$/.test(part));

  const data = { country: "bd" };
  if (digits) {
    data.ph = digits;
    data.external_id = digits;
  }
  if (parts[0]) data.fn = parts[0];
  if (parts.length > 1) data.ln = parts[parts.length - 1];
  if (district) data.st = String(district).toLowerCase().replace(/[^a-z]/g, "");
  return data;
}



export function initMetaPixel() {
  if (loading || typeof window === "undefined") return loading;
  if (window.location.pathname.startsWith("/admin")) return null;

  loading = fetch(`${API_URL}/api/store/tracking-config`)
    .then((response) => response.json())
    .then((json) => {
      if (!json?.metaPixelId) return;
      const id = json.metaPixelId;

      // A logged-in customer: match their events to them
      return fetch(`${API_URL}/api/store/account/me`, { credentials: "include" })
        .then((response) => response.json())
        .catch(() => null)
        .then((me) => {
          installPixel(id, me?.account?.phone ? matchData(me.account) : null);
          pixelId = id;
        });
    })
    .then(() => {
      if (!pixelId || !window.fbq) return;
      while (queue.length) send(...queue.shift());
    })
    .catch(() => {})
    .finally(() => {
      settled = true;
      queue.length = 0;
    });

  return loading;
}

function send(eventName, customData, eventId, serverCopy) {
  window.fbq("track", eventName, customData || {}, { eventID: eventId });

  if (!serverCopy) return;
  fetch(`${API_URL}/api/store/track`, {
    method: "POST",
    credentials: "include",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventName, eventId, url: window.location.href, customData }),
  }).catch(() => {});
}

/**
 * trackMeta("AddToCart", { value, content_ids, ... })
 * options.eventId: use a fixed ID (Purchase uses the order ID)
 * options.serverCopy: false when the server already sends it (Purchase)
 */
export function trackMeta(eventName, customData = {}, options = {}) {
  if (typeof window === "undefined") return;
  if (window.location.pathname.startsWith("/admin")) return;

  const eventId = options.eventId || newEventId(eventName);
  const serverCopy = options.serverCopy !== false;

  if (pixelId && window.fbq) send(eventName, customData, eventId, serverCopy);
  else if (loading && !settled) queue.push([eventName, customData, eventId, serverCopy]);
}
