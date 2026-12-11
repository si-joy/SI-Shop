// PARCEL TRACKING TIMELINE FROM STEADFAST
// Steadfast returns every step of a parcel (received at hub, assigned to
// rider, rider note ...) from /trackings_by_invoice/{invoice}.
// Results are kept in memory for a few minutes so Steadfast is not called on
// every page view. A "tracking_update" webhook clears the cached copy.

const STEADFAST_BASE_URL = "https://portal.packzy.com/api/v1";
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map(); // invoice -> { at, steps }

function credentials() {
  const apiKey = process.env.STEADFAST_API_KEY;
  const secretKey = process.env.STEADFAST_SECRET_KEY;
  if (!apiKey || !secretKey) return null;
  return { "Api-Key": apiKey, "Secret-Key": secretKey, Accept: "application/json" };
}

function pick(object, pattern) {
  for (const [key, value] of Object.entries(object || {})) {
    if (pattern.test(key) && value != null && typeof value !== "object" && String(value).trim()) {
      return String(value).trim();
    }
  }
  return null;
}

const BD_PHONE = /(?:\+?88)?01[3-9]\d{8}/;

// Look through nested objects (e.g. step.rider.phone) for rider details
function findRider(value, depth = 0, insideRider = false) {
  if (!value || typeof value !== "object" || depth > 4) return {};
  let name = null;
  let phone = null;
  for (const [key, inner] of Object.entries(value)) {
    const riderKey = /rider|delivery_?man|deliveryman|agent/i.test(key);
    if (inner && typeof inner === "object") {
      const found = findRider(inner, depth + 1, insideRider || riderKey);
      name = name || found.name;
      phone = phone || found.phone;
      continue;
    }
    if (inner == null || !String(inner).trim()) continue;
    const text = String(inner).trim();
    if ((riderKey || insideRider) && /phone|mobile|contact|number/i.test(key) && BD_PHONE.test(text)) {
      phone = phone || text.match(BD_PHONE)[0];
    } else if ((riderKey && /name|^rider$/i.test(key)) || (insideRider && /name/i.test(key))) {
      name = name || text;
    }
  }
  return { name, phone };
}

// Steadfast's own wording → words a customer understands
function friendlyText(raw) {
  let text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return null;

  // internal noise
  if (/^status has been updated as/i.test(text)) return null;

  text = text
    .replace(/\s*by\s+sender\s*\((api|panel|web)\)\.?/i, "")
    .replace(/\s*\((api|panel|web)\)/gi, "")
    .replace(/\.?\s*dispatch id:?\s*\S+/i, "")
    .replace(/\s*without listing/i, "");

  const hub = (value) => value.replace(/\.$/, "").trim().replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase());

  let match;
  if (/^consignment created/i.test(text)) return "Parcel booked with Steadfast courier.";
  if ((match = text.match(/^consignment has been received at (.+)$/i))) return `Parcel reached ${hub(match[1])}.`;
  if ((match = text.match(/^consignment sent to (.+)$/i))) return `Parcel on its way to ${hub(match[1])}.`;
  if (/^assigned to rider/i.test(text)) return "A delivery rider has your parcel.";
  if (/marked as delivered/i.test(text)) return "Delivered. Thank you!";
  if (/partial(ly)? delivered/i.test(text)) return "Partly delivered.";
  if (/marked as cancelled|cancelled by rider/i.test(text)) return "Delivery was not completed.";

  return text.replace(/\bconsignment\b/gi, "parcel").replace(/^parcel/, "Parcel");
}

// Turn one Steadfast step into { text, at, riderName, riderPhone }
function normalizeStep(step) {
  if (typeof step === "string") {
    const text = friendlyText(step);
    return text ? { text, at: null } : null;
  }
  if (!step || typeof step !== "object") return null;

  const rawText =
    pick(step, /^(text|message|tracking_message|note|details?|description|status_text|status)$/i) ||
    pick(step, /text|message/i);

  const text = friendlyText(rawText);
  if (!text) return null;

  const rider = findRider(step);
  // a phone number written inside the step text itself
  const phoneInText = String(rawText || "").match(BD_PHONE)?.[0] || null;

  return {
    text,
    at: pick(step, /^(created_at|updated_at|time|date|timestamp)$/i),
    riderName: rider.name || null,
    riderPhone: rider.phone || phoneInText,
  };
}

function findSteps(json) {
  const candidates = [json?.tracking, json?.trackings, json?.data?.tracking, json?.data, json];
  const list = candidates.find((value) => Array.isArray(value)) || [];
  const steps = list.map(normalizeStep).filter(Boolean);

  // newest first
  steps.sort((a, b) => {
    const ta = a.at ? Date.parse(String(a.at).replace(" ", "T")) : NaN;
    const tb = b.at ? Date.parse(String(b.at).replace(" ", "T")) : NaN;
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return tb - ta;
  });

  // Rider details given once for the whole parcel: show them on the
  // "rider has your parcel" step
  const parcelRider = findRider(json && !Array.isArray(json) ? { ...json, tracking: undefined, trackings: undefined, data: Array.isArray(json.data) ? undefined : json.data } : {});
  if (parcelRider.name || parcelRider.phone) {
    const assigned = steps.find((step) => /rider has your parcel/i.test(step.text));
    if (assigned && !assigned.riderPhone) {
      assigned.riderName = assigned.riderName || parcelRider.name;
      assigned.riderPhone = parcelRider.phone;
    }
  }

  return steps;
}

// For the admin: what Steadfast actually returns (to check the fields)
export async function getRawTracking(invoice) {
  const headers = credentials();
  if (!headers || !invoice) return null;
  const response = await fetch(
    `${STEADFAST_BASE_URL}/trackings_by_invoice/${encodeURIComponent(String(invoice))}`,
    { headers, signal: AbortSignal.timeout(12000) }
  );
  return { status: response.status, body: await response.json().catch(() => null) };
}

export function clearTrackingCache(invoice) {
  if (invoice) cache.delete(String(invoice));
  else cache.clear();
}

export async function getParcelTracking(invoice) {
  if (!invoice) return { steps: [], available: false };

  const key = String(invoice);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return { steps: cached.steps, available: true };
  }

  const headers = credentials();
  if (!headers) return { steps: [], available: false };

  try {
    const response = await fetch(
      `${STEADFAST_BASE_URL}/trackings_by_invoice/${encodeURIComponent(key)}`,
      { headers, signal: AbortSignal.timeout(12000) }
    );
    const json = await response.json().catch(() => null);

    if (!response.ok || !json) {
      // keep showing an older copy if we have one
      return { steps: cached?.steps || [], available: Boolean(cached) };
    }

    const steps = findSteps(json);
    cache.set(key, { at: Date.now(), steps });
    if (cache.size > 2000) cache.delete(cache.keys().next().value);

    return { steps, available: true };
  } catch (error) {
    console.error("Steadfast tracking error:", error.message);
    return { steps: cached?.steps || [], available: Boolean(cached) };
  }
}
