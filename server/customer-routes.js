// LUMISO CUSTOMER MANAGEMENT API
// Customers are grouped by phone number from their orders.

const PHONE_REGEX = /^01[3-9][0-9]{8}$/;

export const CUSTOMER_TAGS = ["normal", "vip", "risky", "blocked"];

function respond(res, error, fallback) {
  if (["42P01", "42703"].includes(error.code)) {
    return res.status(500).json({
      success: false,
      message: "Database update required. Run: npm run migrate",
    });
  }

  if (!error.status) console.error("Customer API error:", error);

  return res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : fallback,
  });
}

const SUMMARY_SQL = `
  SELECT
    o.phone,
    (ARRAY_AGG(o.customer_name ORDER BY o.created_at DESC))[1] AS name,
    (ARRAY_AGG(o.district ORDER BY o.created_at DESC))[1] AS district,
    (ARRAY_AGG(o.upazila ORDER BY o.created_at DESC))[1] AS upazila,
    (ARRAY_AGG(o.address ORDER BY o.created_at DESC))[1] AS address,
    COUNT(*)::int AS order_count,
    COUNT(*) FILTER (WHERE o.status = 'delivered')::int AS delivered_count,
    COUNT(*) FILTER (WHERE o.status = 'returned')::int AS returned_count,
    COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled_count,
    COUNT(*) FILTER (WHERE o.status = 'pending')::int AS pending_count,
    COALESCE(SUM(o.total) FILTER (WHERE o.status = 'delivered'), 0) AS total_spent,
    MIN(o.created_at) AS first_order_at,
    MAX(o.created_at) AS last_order_at,
    COALESCE(MAX(cp.tag), 'normal') AS tag,
    MAX(cp.note) AS note
  FROM public.orders o
  LEFT JOIN public.customer_profiles cp ON cp.phone = o.phone
`;

// Quick risk label from order history.
// Only parcels that were SENT and came back count as risk.
// Cancelling before shipping (customer changed mind on the phone) costs
// nothing, so it is not counted.
export function customerBadge(row) {
  const delivered = Number(row.delivered_count);
  const returned = Number(row.returned_count);
  const shipped = delivered + returned;

  if (row.tag === "blocked") return "blocked";
  if (row.tag === "risky") return "risky";
  if (row.tag === "vip") return "vip";
  if (returned >= 2 && returned / shipped >= 0.5) return "risky";
  if (delivered >= 2) return "repeat";
  if (Number(row.order_count) === 1) return "new";
  return "normal";
}

export function registerCustomerRoutes(app, pool, requireAdmin) {
  // ALL CUSTOMERS
  app.get("/api/admin/customers", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        ${SUMMARY_SQL}
        GROUP BY o.phone
        ORDER BY MAX(o.created_at) DESC
        LIMIT 2000
      `);

      const customers = result.rows.map((row) => ({ ...row, badge: customerBadge(row) }));

      const summary = {
        total: customers.length,
        repeat: customers.filter((c) => c.delivered_count >= 2).length,
        risky: customers.filter((c) => c.badge === "risky" || c.badge === "blocked").length,
        vip: customers.filter((c) => c.tag === "vip").length,
      };

      return res.json({ success: true, customers, summary });
    } catch (error) {
      return respond(res, error, "Unable to load customers.");
    }
  });

  // ONE CUSTOMER + ORDER HISTORY
  app.get("/api/admin/customers/:phone", requireAdmin, async (req, res) => {
    const phone = String(req.params.phone || "");

    if (!PHONE_REGEX.test(phone)) {
      return res.status(400).json({ success: false, message: "Invalid phone number." });
    }

    try {
      const summary = await pool.query(
        `
        ${SUMMARY_SQL}
        WHERE o.phone = $1
        GROUP BY o.phone
        `,
        [phone]
      );

      if (!summary.rows[0]) {
        return res.status(404).json({ success: false, message: "Customer not found." });
      }

      const orders = await pool.query(
        `
        SELECT
          o.id, o.created_at, o.status, o.payment_status, o.total,
          COALESCE(o.discount, 0) AS discount,
          COALESCE(
            STRING_AGG(oi.product_name || ' × ' || oi.quantity, ', ' ORDER BY oi.product_name),
            ''
          ) AS products
        FROM public.orders o
        LEFT JOIN public.order_items oi ON oi.order_id = o.id
        WHERE o.phone = $1
        GROUP BY o.id
        ORDER BY o.created_at DESC
        `,
        [phone]
      );

      const customer = { ...summary.rows[0], badge: customerBadge(summary.rows[0]) };

      return res.json({ success: true, customer, orders: orders.rows });
    } catch (error) {
      return respond(res, error, "Unable to load customer.");
    }
  });

  // TAG / NOTE
  app.put("/api/admin/customers/:phone", requireAdmin, async (req, res) => {
    const phone = String(req.params.phone || "");
    const tag = String(req.body?.tag || "normal");
    const note = String(req.body?.note || "").trim().slice(0, 1000) || null;

    if (!PHONE_REGEX.test(phone) || !CUSTOMER_TAGS.includes(tag)) {
      return res.status(400).json({ success: false, message: "Invalid customer details." });
    }

    try {
      await pool.query(
        `
        INSERT INTO public.customer_profiles (phone, tag, note, updated_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (phone) DO UPDATE
        SET tag = EXCLUDED.tag, note = EXCLUDED.note, updated_at = NOW()
        `,
        [phone, tag, note]
      );

      return res.json({ success: true, message: "Customer saved." });
    } catch (error) {
      return respond(res, error, "Unable to save customer.");
    }
  });
}

// Used by checkout: blocked phone numbers cannot place orders
export async function isPhoneBlocked(client, phone) {
  try {
    const result = await client.query(
      "SELECT 1 FROM public.customer_profiles WHERE phone = $1 AND tag = 'blocked'",
      [phone]
    );
    return result.rows.length > 0;
  } catch (error) {
    if (error.code === "42P01") return false;
    throw error;
  }
}
