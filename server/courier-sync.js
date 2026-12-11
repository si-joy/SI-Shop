// APPLY A STEADFAST DELIVERY STATUS TO A LUMISO ORDER
// Used by the webhook and by the "Sync" buttons.
//
// delivered          → order Delivered, payment Paid
// partial_delivered  → order Returned, money collected saved (e.g. delivery charge), stock back
// cancelled          → order Returned (parcel came back), stock back
// anything else      → only the courier status text is saved

const ACTIVE_STATUSES = ["confirmed", "processing", "shipped"];

function money(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) / 100 : null;
}

// Put stock back for every item of the order
async function restoreStock(client, order, note) {
  const items = await client.query(
    "SELECT product_id, quantity FROM public.order_items WHERE order_id = $1 AND product_id IS NOT NULL ORDER BY product_id",
    [order.id]
  );

  for (const item of items.rows) {
    const updated = await client.query(
      "UPDATE public.products SET stock = stock + $1, updated_at = NOW() WHERE id = $2 RETURNING stock",
      [item.quantity, item.product_id]
    );

    if (!updated.rows[0]) continue;

    await client.query(
      `
      INSERT INTO public.stock_movements
        (product_id, change, stock_after, movement_type, reference_id, note, created_by)
      VALUES ($1, $2, $3, 'order_return', $4, $5, 'steadfast')
      `,
      [item.product_id, item.quantity, updated.rows[0].stock, order.id, note]
    );
  }
}

/**
 * Must be called inside an open transaction (client).
 * match: { orderId } or { consignmentId } or { invoice }
 * update: { status, codAmount?, deliveryCharge?, message? }
 */
export async function applyCourierStatus(client, match, update) {
  const where = match.orderId
    ? ["id = $1", match.orderId]
    : match.consignmentId
      ? ["steadfast_consignment_id = $1::bigint", match.consignmentId]
      : ["courier_invoice = $1", match.invoice];

  const found = await client.query(
    `SELECT * FROM public.orders WHERE ${where[0]} FOR UPDATE`,
    [where[1]]
  );

  if (found.rows.length !== 1) {
    const error = new Error(found.rows.length ? "Multiple matching orders found." : "Matching order not found.");
    error.status = 404;
    throw error;
  }

  const order = found.rows[0];
  const courierStatus = String(update.status || "").trim().toLowerCase();
  const courierCharge = money(update.deliveryCharge);
  const collected = money(update.codAmount);
  const shortId = String(order.id).slice(0, 8);

  let nextStatus = order.status;
  let paymentStatus = order.payment_status || "unpaid";
  let returnCollected = Number(order.return_collected || 0);
  let note = null;
  const active = ACTIVE_STATUSES.includes(order.status);

  if (courierStatus === "delivered" && active) {
    nextStatus = "delivered";
    if (paymentStatus === "unpaid") paymentStatus = "paid";
    note = "Steadfast: delivered";
  } else if (courierStatus === "partial_delivered" && active) {
    nextStatus = "returned";
    if (collected !== null) returnCollected = Math.min(collected, Number(order.total));
    note = `Steadfast: partial delivery${collected !== null ? `, collected ৳${returnCollected}` : ""}. If the customer kept a product, adjust stock in Inventory.`;
  } else if (courierStatus === "cancelled" && active && order.steadfast_consignment_id) {
    nextStatus = "returned";
    note = "Steadfast: parcel cancelled / returned";
  }

  const statusChanged = nextStatus !== order.status;

  // Stock comes back when a held order is returned
  if (statusChanged && nextStatus === "returned" && order.stock_deducted) {
    await restoreStock(client, order, `Order #${shortId} returned (Steadfast)`);
  }

  const saved = await client.query(
    `
    UPDATE public.orders
    SET
      status = $1,
      payment_status = $2,
      return_collected = $3,
      stock_deducted = CASE WHEN $1 = 'returned' THEN false ELSE stock_deducted END,
      courier_cost = COALESCE($4, courier_cost),
      courier_delivery_status = $5,
      courier_last_checked_at = NOW(),
      courier_error = NULL,
      paid_at = CASE WHEN $2 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
      delivered_at = CASE WHEN $1 = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
      updated_at = NOW()
    WHERE id = $6
    RETURNING id, status, payment_status
    `,
    [nextStatus, paymentStatus, returnCollected, courierCharge, courierStatus || null, order.id]
  );

  if (statusChanged) {
    await client.query(
      `
      INSERT INTO public.order_status_history
        (order_id, from_status, to_status, payment_status, note, changed_by)
      VALUES ($1, $2, $3, $4, $5, 'steadfast')
      `,
      [order.id, order.status, nextStatus, paymentStatus, note]
    );
  }

  return {
    orderId: order.id,
    from: order.status,
    to: saved.rows[0].status,
    changed: statusChanged,
    courierStatus,
  };
}

// Called right after a parcel is booked: order moves to Shipped
export async function markOrderShipped(client, orderId) {
  const result = await client.query(
    `
    WITH previous AS (
      SELECT status FROM public.orders WHERE id = $1
    )
    UPDATE public.orders
    SET status = 'shipped', updated_at = NOW()
    WHERE id = $1 AND status IN ('confirmed', 'processing')
    RETURNING
      (SELECT status FROM previous) AS from_status,
      payment_status,
      steadfast_tracking_code
    `,
    [orderId]
  );

  if (result.rows[0]) {
    await client.query(
      `
      INSERT INTO public.order_status_history
        (order_id, from_status, to_status, payment_status, note, changed_by)
      VALUES ($1, $2, 'shipped', $3, $4, 'steadfast')
      `,
      [orderId, result.rows[0].from_status, result.rows[0].payment_status, `Booked in Steadfast · ${result.rows[0].steadfast_tracking_code || ""}`]
    );
  }
}
