// NEW ORDER EMAIL
// Sends a short email to the shop owner for every website order.
// Uses Resend (https://resend.com) over HTTPS — no extra npm package.
//
// Settings (.env.server and Hostinger):
//   RESEND_API_KEY      = re_...            (required; without it no email is sent)
//   ORDER_NOTIFY_EMAIL  = your shop email (required for notifications)
//   ORDER_EMAIL_FROM    = SI Shop <orders@your-domain.example>   (optional; only after the
//                         domain is verified in Resend. Default: onboarding@resend.dev,
//                         which can only send to the email you signed up with)
//
// The order is already saved before this runs; an email failure never affects it.

const SITE_URL = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const money = (value) => `৳${Number(value || 0).toLocaleString("en-US")}`;

export async function notifyNewOrder(pool, orderId) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const to = process.env.ORDER_NOTIFY_EMAIL;
  if (!to) return;
  const from = process.env.ORDER_EMAIL_FROM || "SI Shop Orders <onboarding@resend.dev>";

  try {
    const orderResult = await pool.query(
      `
      SELECT id, customer_name, phone, district, upazila, address,
             subtotal, delivery_charge, COALESCE(discount, 0) AS discount, total
      FROM public.orders
      WHERE id = $1
      `,
      [orderId]
    );
    const order = orderResult.rows[0];
    if (!order) return;

    const itemsResult = await pool.query(
      `
      SELECT product_name, quantity, price
      FROM public.order_items
      WHERE order_id = $1
      ORDER BY id
      `,
      [orderId]
    );
    const items = itemsResult.rows;

    const shortId = String(order.id).slice(0, 8).toUpperCase();
    const area = [order.upazila, order.district].filter(Boolean).join(", ");
    const itemLines = items.map(
      (item) => `${item.product_name} × ${item.quantity} = ${money(Number(item.price) * Number(item.quantity))}`
    );

    const text = [
      `New order #${shortId}`,
      "",
      ...itemLines,
      "",
      `Subtotal: ${money(order.subtotal)}`,
      `Delivery: ${money(order.delivery_charge)}`,
      Number(order.discount) > 0 ? `Discount: -${money(order.discount)}` : null,
      `Total (cash on delivery): ${money(order.total)}`,
      "",
      `Name: ${order.customer_name}`,
      `Phone: ${order.phone}`,
      `Address: ${order.address}, ${area}`,
      "",
      `Open in admin: ${SITE_URL}/admin/orders/${order.id}`,
    ]
      .filter((line) => line !== null)
      .join("\n");

    const rows = items
      .map(
        (item) => `
          <tr>
            <td style="padding:6px 0">${escapeHtml(item.product_name)} × ${Number(item.quantity)}</td>
            <td style="padding:6px 0;text-align:right">${money(Number(item.price) * Number(item.quantity))}</td>
          </tr>`
      )
      .join("");

    const html = `
      <div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a;max-width:520px">
        <h2 style="margin:0 0 4px">New order #${shortId}</h2>
        <p style="margin:0 0 16px;color:#64748b">Cash on delivery · call to confirm</p>

        <table style="width:100%;border-collapse:collapse">${rows}
          <tr><td style="padding:6px 0;border-top:1px solid #e2e8f0">Delivery</td>
              <td style="padding:6px 0;border-top:1px solid #e2e8f0;text-align:right">${money(order.delivery_charge)}</td></tr>
          ${Number(order.discount) > 0 ? `<tr><td style="padding:6px 0">Discount</td><td style="padding:6px 0;text-align:right">-${money(order.discount)}</td></tr>` : ""}
          <tr><td style="padding:6px 0;font-weight:bold">Total</td>
              <td style="padding:6px 0;text-align:right;font-weight:bold">${money(order.total)}</td></tr>
        </table>

        <p style="margin:16px 0 4px"><b>${escapeHtml(order.customer_name)}</b></p>
        <p style="margin:0 0 4px"><a href="tel:${escapeHtml(order.phone)}">${escapeHtml(order.phone)}</a></p>
        <p style="margin:0 0 16px">${escapeHtml(order.address)}, ${escapeHtml(area)}</p>

        <a href="${SITE_URL}/admin/orders/${escapeHtml(order.id)}"
           style="display:inline-block;background:#2563eb;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">
          Open order
        </a>
      </div>`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `New order #${shortId} — ${money(order.total)} — ${order.customer_name}`,
        text,
        html,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error(`Order email failed (${response.status}): ${body.slice(0, 200)}`);
    }
  } catch (error) {
    console.error("Order email error:", error.message);
  }
}
