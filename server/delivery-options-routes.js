// SELF DELIVERY AND PARCEL REDIRECT
//
// Self delivery: an order near you that you deliver yourself instead of
// Steadfast. Courier booking is skipped and the courier cost is your own
// (0 by default), so profit stays right.
//
// Redirect: a Steadfast parcel the customer refused, sent on to a new
// customer before it comes back (Steadfast charges half delivery for this).
// The refused order becomes "returned" without putting stock back, a new
// order is made for the new customer with the same items, and the parcel
// (consignment, tracking code) moves to the new order so Steadfast updates
// land there.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deliveryFee } from "./delivery.js";
import { getCourierCosts } from "./finance-routes.js";
import { getRawTracking } from "./parcel-tracking.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHONE = /^01[3-9][0-9]{8}$/;

const migrationFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
  "010_delivery_options.sql"
);

// New columns are added on first use, so no manual migration is needed
let ready = null;
export function ensureDeliveryColumns(pool) {
  if (!ready) {
    ready = readFile(migrationFile, "utf8")
      .then((sql) => pool.query(sql))
      .catch((error) => {
        ready = null;
        throw error;
      });
  }
  return ready;
}

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function money(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(number) && number >= 0 ? number : NaN;
}

function text(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

const isCourierBooked = (order) =>
  Boolean(order.steadfast_consignment_id) ||
  !["not_booked", "booking_failed", null, undefined, ""].includes(order.courier_booking_status);

async function addHistory(client, orderId, from, to, paymentStatus, note, admin) {
  try {
    await client.query(
      `
      INSERT INTO public.order_status_history
        (order_id, from_status, to_status, payment_status, note, changed_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      `,
      [orderId, from, to, paymentStatus, note, admin || null]
    );
  } catch (error) {
    if (error.code !== "42P01") throw error;
  }
}

// Parcel of a refused order → an order the new customer already placed
async function attachToExistingOrder(client, order, targetId, req) {
  const found = await client.query("SELECT * FROM public.orders WHERE id = $1 FOR UPDATE", [targetId]);
  const target = found.rows[0];
  if (!target) throw fail("That order was not found.", 404);
  if (!["pending", "confirmed", "processing"].includes(target.status)) {
    throw fail("That order is already shipped, delivered or closed.", 409);
  }
  if (target.steadfast_consignment_id) throw fail("That order already has its own Steadfast parcel.", 409);

  // The parcel must hold exactly what the customer ordered
  const count = async (id) => {
    const rows = (
      await client.query(
        `SELECT product_id, SUM(quantity)::int AS quantity FROM public.order_items
         WHERE order_id = $1 GROUP BY product_id ORDER BY product_id`,
        [id]
      )
    ).rows;
    return JSON.stringify(rows.map((row) => [row.product_id, row.quantity]));
  };
  if ((await count(order.id)) !== (await count(targetId))) {
    throw fail(
      "The products in the parcel and in that order are not the same. Edit that order's items first, or create a new order instead.",
      409
    );
  }

  const admin = req.admin?.email || null;
  const failedCost = money(req.body?.failed_cost);
  if (Number.isNaN(failedCost)) throw fail("Enter a valid charge for the refused delivery.");
  const redirectInput = money(req.body?.courier_cost);
  if (Number.isNaN(redirectInput)) throw fail("Enter a valid courier charge.");
  const rates = await getCourierCosts(client);
  const halfRate = Math.round(
    (String(target.district || "").toLowerCase() === "dhaka" ? rates.insideDhaka : rates.outsideDhaka) / 2
  );

  // Stock: the parcel's products are already out of stock (refused order).
  // If the customer's order also took stock, the refused order gives its
  // stock back; otherwise the stock simply moves to the customer's order.
  const giveBack = target.stock_deducted === true && order.stock_deducted === true;
  if (giveBack) {
    const items = await client.query(
      `SELECT product_id, SUM(quantity)::int AS quantity FROM public.order_items
       WHERE order_id = $1 AND product_id IS NOT NULL GROUP BY product_id ORDER BY product_id`,
      [order.id]
    );
    for (const item of items.rows) {
      const updated = await client.query(
        "UPDATE public.products SET stock = stock + $1, updated_at = NOW() WHERE id = $2 RETURNING stock",
        [item.quantity, item.product_id]
      );
      if (!updated.rows[0]) continue;
      await client
        .query(
          `INSERT INTO public.stock_movements
             (product_id, change, stock_after, movement_type, reference_id, note, created_by)
           VALUES ($1, $2, $3, 'order_return', $4, $5, $6)`,
          [item.product_id, item.quantity, updated.rows[0].stock, order.id,
            `Order #${order.id.slice(0, 8)} refused, parcel given to #${targetId.slice(0, 8)}`, admin]
        )
        .catch((error) => {
          if (error.code !== "42P01") throw error;
        });
    }
  }

  // 1. Refused order: returned, parcel detached
  await client.query(
    `
    UPDATE public.orders
    SET status = 'returned', stock_deducted = false, redirected_to = $2,
        courier_cost = COALESCE($3, courier_cost),
        steadfast_consignment_id = NULL, courier_invoice = NULL, updated_at = NOW()
    WHERE id = $1
    `,
    [order.id, targetId, failedCost]
  );
  await addHistory(
    client, order.id, order.status, "returned", order.payment_status,
    `Customer refused. Parcel given to ${target.customer_name}'s order #${targetId.slice(0, 8).toUpperCase()}`,
    admin
  );

  // 2. Customer's own order: gets the parcel and is now on the way
  await client.query(
    `
    UPDATE public.orders
    SET
      status = 'shipped',
      stock_deducted = true,
      redirected_from = $2,
      delivery_method = 'courier',
      courier_cost = $3,
      steadfast_consignment_id = $4,
      steadfast_tracking_code = $5,
      courier_invoice = $6,
      courier_booking_status = $7,
      courier_delivery_status = $8,
      courier_booked_at = $9,
      admin_note = TRIM(BOTH E'\n' FROM COALESCE(admin_note, '') || E'\n' || $10),
      updated_at = NOW()
    WHERE id = $1
    `,
    [
      targetId, order.id, redirectInput ?? halfRate,
      order.steadfast_consignment_id, order.steadfast_tracking_code, order.courier_invoice,
      order.courier_booking_status, order.courier_delivery_status, order.courier_booked_at,
      `Sent with the parcel of #${order.id.slice(0, 8).toUpperCase()} (${order.customer_name}) · update address in Steadfast`,
    ]
  );
  await addHistory(
    client, targetId, target.status, "shipped", target.payment_status || "unpaid",
    `Parcel taken over from #${order.id.slice(0, 8).toUpperCase()} (${order.customer_name})`,
    admin
  );

  return { newOrderId: targetId, usedExisting: true, total: Number(target.total) };
}

export function registerDeliveryOptionRoutes(app, pool, requireAdmin) {
  // Add the columns as soon as the server starts
  ensureDeliveryColumns(pool).catch((error) =>
    console.error("Delivery columns not ready:", error.message)
  );

  const handle = (fn) => async (req, res) => {
    let client;
    try {
      await ensureDeliveryColumns(pool);
      if (!UUID.test(String(req.params.id || ""))) throw fail("Invalid order ID.");
      client = await pool.connect();
      await client.query("BEGIN");
      const result = await fn(req, client);
      await client.query("COMMIT");
      res.json({ success: true, ...result });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      if (!error.status) console.error("Delivery option error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : "Something went wrong. Please try again.",
      });
    } finally {
      client?.release();
    }
  };

  const lockOrder = async (client, id) => {
    const found = await client.query("SELECT * FROM public.orders WHERE id = $1 FOR UPDATE", [id]);
    if (!found.rows[0]) throw fail("Order not found.", 404);
    return found.rows[0];
  };

  // ADMIN: Steadfast's raw tracking data for one order (to check fields)
  app.get("/api/admin/orders/:id/tracking-raw", requireAdmin, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.id || ""))) throw fail("Invalid order ID.");
      const found = await pool.query("SELECT courier_invoice FROM public.orders WHERE id = $1", [req.params.id]);
      if (!found.rows[0]?.courier_invoice) throw fail("This order has no Steadfast parcel.", 404);
      res.json({ success: true, invoice: found.rows[0].courier_invoice, steadfast: await getRawTracking(found.rows[0].courier_invoice) });
    } catch (error) {
      res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Could not load tracking." });
    }
  });

  // =========================================================
  // CHOOSE: STEADFAST OR DELIVER MYSELF
  // =========================================================
  app.put(
    "/api/admin/orders/:id/delivery-method",
    requireAdmin,
    handle(async (req, client) => {
      const method = req.body?.method === "self" ? "self" : "courier";
      const order = await lockOrder(client, req.params.id);

      if (isCourierBooked(order)) {
        throw fail("This order is already booked in Steadfast.", 409);
      }
      if (["delivered", "cancelled", "returned"].includes(order.status)) {
        throw fail("This order is already finished.", 409);
      }

      // Self delivery: your own cost (rider, fuel). Empty = 0.
      let courierCost = order.courier_cost;
      if (method === "self") {
        const cost = money(req.body?.cost);
        if (Number.isNaN(cost)) throw fail("Enter a valid delivery cost.");
        courierCost = cost ?? 0;
      } else if (order.delivery_method === "self") {
        courierCost = null; // back to the default Steadfast rate
      }

      const updated = await client.query(
        `
        UPDATE public.orders
        SET delivery_method = $2, courier_cost = $3, updated_at = NOW()
        WHERE id = $1
        RETURNING *
        `,
        [order.id, method, courierCost]
      );

      if (method !== order.delivery_method) {
        await addHistory(
          client,
          order.id,
          order.status,
          order.status,
          order.payment_status,
          method === "self" ? "Delivery: by SI Shop (self delivery)" : "Delivery: Steadfast courier",
          req.admin?.email
        );
      }

      return { order: updated.rows[0] };
    })
  );

  // =========================================================
  // SELF DELIVERY: ONE-TAP STEPS
  // out       → shipped (on the way)
  // delivered → delivered + cash received
  // failed    → returned (customer did not take it; stock goes back)
  // =========================================================
  app.post(
    "/api/admin/orders/:id/self-delivery",
    requireAdmin,
    handle(async (req, client) => {
      const step = String(req.body?.step || "");
      const order = await lockOrder(client, req.params.id);

      if (order.delivery_method !== "self") {
        throw fail("Choose “Deliver myself” for this order first.", 409);
      }

      let status = order.status;
      let paymentStatus = order.payment_status || "unpaid";
      let note = "";

      if (step === "out") {
        if (!["confirmed", "processing"].includes(order.status)) {
          throw fail(
            order.status === "pending"
              ? "Confirm the order first (this also takes the stock out)."
              : "This order can't be sent out now.",
            409
          );
        }
        status = "shipped";
        note = "Out for delivery (self delivery)";
      } else if (step === "delivered") {
        if (!["confirmed", "processing", "shipped"].includes(order.status)) {
          throw fail(
            order.status === "pending" ? "Confirm the order first." : "This order can't be marked delivered now.",
            409
          );
        }
        status = "delivered";
        paymentStatus = "paid";
        note = "Delivered by SI Shop, cash received";
      } else if (step === "failed") {
        if (order.status !== "shipped") throw fail("Only an order that is out for delivery can come back.", 409);
        status = "returned";
        note = "Customer did not take it (self delivery), stock back";
      } else {
        throw fail("Unknown step.");
      }

      // Stock comes back when a self-delivered parcel returns
      if (status === "returned" && order.stock_deducted) {
        const items = await client.query(
          `
          SELECT product_id, SUM(quantity)::int AS quantity
          FROM public.order_items
          WHERE order_id = $1 AND product_id IS NOT NULL
          GROUP BY product_id
          ORDER BY product_id
          `,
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
            VALUES ($1, $2, $3, 'order_return', $4, $5, $6)
            `,
            [item.product_id, item.quantity, updated.rows[0].stock, order.id,
              `Order #${order.id.slice(0, 8)} returned`, req.admin?.email || null]
          ).catch((error) => {
            if (error.code !== "42P01") throw error;
          });
        }
      }

      const updated = await client.query(
        `
        UPDATE public.orders
        SET
          status = $2,
          payment_status = $3,
          stock_deducted = CASE WHEN $2 = 'returned' THEN false ELSE stock_deducted END,
          paid_at = CASE WHEN $3 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
          delivered_at = CASE WHEN $2 = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
          updated_at = NOW()
        WHERE id = $1
        RETURNING *
        `,
        [order.id, status, paymentStatus]
      );

      await addHistory(client, order.id, order.status, status, paymentStatus, note, req.admin?.email);
      return { order: updated.rows[0], step };
    })
  );

  // =========================================================
  // ORDERS THE NEW CUSTOMER ALREADY PLACED (so no duplicate is made)
  // =========================================================
  app.get("/api/admin/orders/:id/redirect-candidates", requireAdmin, async (req, res) => {
    try {
      await ensureDeliveryColumns(pool);
      if (!UUID.test(String(req.params.id || ""))) throw fail("Invalid order ID.");
      const phone = String(req.query.phone || "").replace(/\D/g, "").replace(/^880/, "0");
      if (!PHONE.test(phone)) return res.json({ success: true, orders: [] });

      const result = await pool.query(
        `
        SELECT
          o.id, o.customer_name, o.phone, o.district, o.upazila, o.address,
          o.total, o.status, o.created_at,
          COALESCE(json_agg(json_build_object(
            'product_id', i.product_id, 'name', i.product_name, 'quantity', i.quantity
          ) ORDER BY i.id) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
        FROM public.orders o
        LEFT JOIN public.order_items i ON i.order_id = o.id
        WHERE o.phone = $1
          AND o.id <> $2
          AND o.status IN ('pending', 'confirmed', 'processing')
          AND o.steadfast_consignment_id IS NULL
          AND COALESCE(o.delivery_method, 'courier') = 'courier'
        GROUP BY o.id
        ORDER BY o.created_at DESC
        LIMIT 10
        `,
        [phone, req.params.id]
      );
      res.json({ success: true, orders: result.rows });
    } catch (error) {
      res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Could not load orders." });
    }
  });

  // =========================================================
  // SEND A REFUSED STEADFAST PARCEL TO A NEW CUSTOMER
  // =========================================================
  app.post(
    "/api/admin/orders/:id/redirect",
    requireAdmin,
    handle(async (req, client) => {
      const order = await lockOrder(client, req.params.id);

      if (!order.steadfast_consignment_id) {
        throw fail("Only a parcel booked in Steadfast can be sent to another customer.", 409);
      }
      if (!["shipped", "processing", "confirmed"].includes(order.status)) {
        throw fail("This parcel is already delivered, cancelled or returned.", 409);
      }
      if (order.redirected_to) throw fail("This parcel was already sent to another customer.", 409);

      // The new customer already ordered on the website / by phone:
      // give the parcel to that order instead of making a new one
      const targetId = String(req.body?.target_order_id || "");
      if (targetId) {
        if (!UUID.test(targetId) || targetId === order.id) throw fail("Choose a valid order.");
        return attachToExistingOrder(client, order, targetId, req);
      }

      const customer = {
        name: text(req.body?.name, 120),
        phone: text(req.body?.phone, 20).replace(/\D/g, "").replace(/^880/, "0"),
        district: text(req.body?.district, 80),
        upazila: text(req.body?.upazila, 80),
        address: text(req.body?.address, 500),
      };
      if (customer.name.length < 2) throw fail("Enter the new customer's name.");
      if (!PHONE.test(customer.phone)) throw fail("Enter a valid 11-digit phone number.");
      if (!customer.district || !customer.upazila) throw fail("Choose district and area.");
      if (customer.address.length < 5) throw fail("Enter the full address.");
      if (customer.phone === order.phone) throw fail("This is the same customer's number.");

      const items = (
        await client.query("SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY id", [order.id])
      ).rows;
      if (items.length === 0) throw fail("This order has no items.");

      const subtotal = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
      const deliveryCharge = deliveryFee(customer.district);

      // What the new customer pays (cash on delivery)
      const codInput = money(req.body?.cod);
      if (Number.isNaN(codInput)) throw fail("Enter a valid amount to collect.");
      const cod = codInput ?? subtotal + deliveryCharge;
      if (cod > subtotal + deliveryCharge) {
        throw fail(`The amount to collect can't be more than ৳${subtotal + deliveryCharge}.`);
      }
      const discount = Math.round((subtotal + deliveryCharge - cod) * 100) / 100;

      // Steadfast's charge for the redirect (half delivery by default)
      const rates = await getCourierCosts(client);
      const defaultHalf =
        Math.round(
          (String(customer.district).toLowerCase() === "dhaka" ? rates.insideDhaka : rates.outsideDhaka) / 2
        );
      const redirectCost = money(req.body?.courier_cost);
      if (Number.isNaN(redirectCost)) throw fail("Enter a valid courier charge.");

      // What the first, refused delivery cost you (full charge by default)
      const failedCost = money(req.body?.failed_cost);
      if (Number.isNaN(failedCost)) throw fail("Enter a valid charge for the refused delivery.");

      const newId = randomUUID();
      const admin = req.admin?.email || null;

      // 1. The refused order: detach the parcel, mark returned, stock stays out
      await client.query(
        `
        UPDATE public.orders
        SET
          status = 'returned',
          stock_deducted = false,
          redirected_to = $2,
          courier_cost = COALESCE($3, courier_cost),
          steadfast_consignment_id = NULL,
          courier_invoice = NULL,
          updated_at = NOW()
        WHERE id = $1
        `,
        [order.id, newId, failedCost]
      );
      await addHistory(
        client, order.id, order.status, "returned", order.payment_status,
        `Customer refused. Parcel sent to ${customer.name} (#${newId.slice(0, 8).toUpperCase()}); stock moved with it`,
        admin
      );

      // 2. The new customer's order: same items, same parcel, stock already out
      await client.query(
        `
        INSERT INTO public.orders (
          id, customer_name, phone, district, upazila, address,
          subtotal, delivery_charge, discount, total,
          payment_method, payment_status, status, stock_deducted,
          admin_note, source, delivery_method, redirected_from, courier_cost,
          steadfast_consignment_id, steadfast_tracking_code, courier_invoice,
          courier_booking_status, courier_delivery_status, courier_booked_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10,
          'cod', 'unpaid', 'shipped', true,
          $11, $12, 'courier', $13, $14,
          $15, $16, $17,
          $18, $19, $20
        )
        `,
        [
          newId, customer.name, customer.phone, customer.district, customer.upazila, customer.address,
          subtotal, deliveryCharge, discount, cod,
          `Parcel of #${order.id.slice(0, 8).toUpperCase()} (${order.customer_name}) sent to this customer`,
          order.source || "other", order.id, redirectCost ?? defaultHalf,
          order.steadfast_consignment_id, order.steadfast_tracking_code, order.courier_invoice,
          order.courier_booking_status, order.courier_delivery_status, order.courier_booked_at,
        ]
      );

      for (const item of items) {
        await client.query(
          `
          INSERT INTO public.order_items
            (order_id, product_id, product_name, product_slug, price, quantity, unit_cost)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          `,
          [newId, item.product_id, item.product_name, item.product_slug ?? null, item.price, item.quantity, item.unit_cost ?? null]
        );
      }

      await addHistory(
        client, newId, null, "shipped", "unpaid",
        `Parcel taken over from #${order.id.slice(0, 8).toUpperCase()} (${order.customer_name}) · update address in Steadfast`,
        admin
      );

      return { newOrderId: newId };
    })
  );
}
