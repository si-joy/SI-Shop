
import { randomUUID } from "node:crypto";
import { deliveryFee } from "./delivery.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_STATUSES = new Set([
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
]);

const PHONE_REGEX = /^01[3-9][0-9]{8}$/;

export const ORDER_SOURCES = [
  "website",
  "facebook",
  "instagram",
  "whatsapp",
  "phone",
  "other",
];

const VALID_PAYMENT_STATUSES = new Set([
  "unpaid",
  "paid",
  "refunded",
]);

// MANUAL STATUS FLOW (courier not booked)
export const STATUS_TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

// STATUSES WHERE PRODUCT STOCK IS HELD BY THE ORDER
const STOCK_HELD_STATUSES = new Set([
  "confirmed",
  "processing",
  "shipped",
  "delivered",
]);

// CUSTOMER DETAILS CAN BE EDITED BEFORE SHIPPING
const CUSTOMER_EDITABLE_STATUSES = new Set([
  "pending",
  "confirmed",
  "processing",
]);

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function toCents(value) {
  const number = Number(value);

  if (
    !Number.isFinite(number) ||
    number < 0 ||
    number > 100000000
  ) {
    throw fail("Invalid product amount.");
  }

  return Math.round(number * 100);
}

function respondError(res, error) {
  console.error("Admin order error:", error);

  // Missing table/column: database migration has not been run
  if (["42P01", "42703"].includes(error.code)) {
    return res.status(500).json({
      success: false,
      message:
        "Database update required. Run: npm run migrate",
    });
  }

  return res.status(error.status || 500).json({
    success: false,
    message:
      error.status
        ? error.message
        : "Unable to process order. Please try again.",
  });
}

export function registerAdminOrderRoutes(
  app,
  pool,
  requireAdmin
) {
  // GET ONE ORDER WITH ITS ITEMS
  // =========================================================
  // CREATE ORDER BY ADMIN (Facebook message, phone call ...)
  // =========================================================
  app.post(
    "/api/admin/orders",
    requireAdmin,
    async (req, res) => {
      const body = req.body || {};
      const text = (value, max) =>
        String(value ?? "").trim().slice(0, max);

      const customer = {
        name: text(body.customerName, 150),
        phone: text(body.phone, 20),
        district: text(body.district, 100),
        upazila: text(body.upazila, 100),
        address: text(body.address, 500),
      };

      const source = ORDER_SOURCES.includes(body.source)
        ? body.source
        : "facebook";

      const confirmNow = body.confirmNow === true;
      const adminNote = text(body.adminNote, 2000);
      const discount = Math.round(Number(body.discount || 0) * 100) / 100;
      const deliveryInput =
        body.deliveryCharge === "" || body.deliveryCharge == null
          ? null
          : Number(body.deliveryCharge);
      const items = Array.isArray(body.items) ? body.items : [];

      if (
        customer.name.length < 2 ||
        !PHONE_REGEX.test(customer.phone) ||
        !customer.district ||
        !customer.upazila ||
        customer.address.length < 5
      ) {
        return res.status(400).json({
          success: false,
          message: "Please fill name, phone (01XXXXXXXXX), district, thana and address.",
        });
      }

      if (
        !Number.isFinite(discount) ||
        discount < 0 ||
        (deliveryInput !== null &&
          (!Number.isFinite(deliveryInput) || deliveryInput < 0 || deliveryInput > 10000))
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid discount or delivery charge.",
        });
      }

      const seen = new Set();

      if (
        items.length < 1 ||
        items.length > 30 ||
        items.some((item) => {
          const ok =
            UUID_REGEX.test(String(item?.product_id || "")) &&
            Number.isSafeInteger(item?.quantity) &&
            item.quantity >= 1 &&
            item.quantity <= 1000 &&
            !seen.has(item.product_id);
          seen.add(item?.product_id);
          return !ok;
        })
      ) {
        return res.status(400).json({
          success: false,
          message: "Add products with a valid quantity (each product once).",
        });
      }

      const orderId = randomUUID();
      const status = confirmNow ? "confirmed" : "pending";
      let client;

      try {
        client = await pool.connect();
        await client.query("BEGIN");

        // LOCK PRODUCTS (sorted to avoid deadlocks)
        const products = new Map();

        for (const productId of [...seen].sort()) {
          const result = await client.query(
            `
            SELECT id, name, slug, price, stock, cost_price, is_active
            FROM public.products
            WHERE id = $1
            FOR UPDATE
            `,
            [productId]
          );

          if (!result.rows[0]) {
            throw fail("A selected product no longer exists.", 409);
          }

          products.set(productId, result.rows[0]);
        }

        let subtotalCents = 0;

        for (const item of items) {
          const product = products.get(item.product_id);

          if (confirmNow && Number(product.stock) < item.quantity) {
            throw fail(
              `Only ${product.stock} in stock for ${product.name}.`,
              409
            );
          }

          subtotalCents += toCents(product.price) * item.quantity;
        }

        const subtotal = subtotalCents / 100;
        const deliveryCharge =
          deliveryInput === null
            ? deliveryFee(customer.district)
            : Math.round(deliveryInput * 100) / 100;

        if (discount > subtotal + deliveryCharge) {
          throw fail("Discount cannot be more than the order total.");
        }

        const total =
          Math.round((subtotal + deliveryCharge - discount) * 100) / 100;

        await client.query(
          `
          INSERT INTO public.orders (
            id, customer_name, phone, district, upazila, address,
            subtotal, delivery_charge, discount, total,
            payment_method, payment_status, status, stock_deducted,
            admin_note, source
          )
          VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10,
            'cod', 'unpaid', $11, $12,
            $13, $14
          )
          `,
          [
            orderId,
            customer.name,
            customer.phone,
            customer.district,
            customer.upazila,
            customer.address,
            subtotal,
            deliveryCharge,
            discount,
            total,
            status,
            confirmNow,
            adminNote,
            source,
          ]
        );

        for (const item of items) {
          const product = products.get(item.product_id);

          const itemResult = await client.query(
            `
            INSERT INTO public.order_items
              (order_id, product_id, product_name, product_slug, price, quantity, unit_cost)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id
            `,
            [
              orderId,
              product.id,
              product.name,
              product.slug,
              Number(product.price),
              item.quantity,
              confirmNow ? Number(product.cost_price || 0) : null,
            ]
          );

          // CONFIRMED NOW: TAKE STOCK
          if (confirmNow && itemResult.rows[0]) {
            const updated = await client.query(
              `
              UPDATE public.products
              SET stock = stock - $1, updated_at = NOW()
              WHERE id = $2
              RETURNING stock
              `,
              [item.quantity, product.id]
            );

            await client.query(
              `
              INSERT INTO public.stock_movements
                (product_id, change, stock_after, movement_type, reference_id, note, created_by)
              VALUES ($1, $2, $3, 'order_out', $4, $5, $6)
              `,
              [
                product.id,
                -item.quantity,
                updated.rows[0].stock,
                orderId,
                `Order #${orderId.slice(0, 8)} confirmed`,
                req.admin?.email || null,
              ]
            );
          }
        }

        await client.query(
          `
          INSERT INTO public.order_status_history
            (order_id, from_status, to_status, payment_status, note, changed_by)
          VALUES ($1, NULL, $2, 'unpaid', $3, $4)
          `,
          [
            orderId,
            status,
            `Created by admin (${source})${discount > 0 ? ` · Discount ৳${discount}` : ""}`,
            req.admin?.email || null,
          ]
        );

        await client.query("COMMIT");

        return res.status(201).json({
          success: true,
          message: confirmNow
            ? "Order created and confirmed. Stock updated."
            : "Order created as pending.",
          orderId,
          total,
        });
      } catch (error) {
        if (client) await client.query("ROLLBACK").catch(() => {});
        return respondError(res, error);
      } finally {
        client?.release();
      }
    }
  );

  app.get(
    "/api/admin/orders/:id",
    requireAdmin,
    async (req, res) => {
      const id = req.params.id;

      if (!UUID_REGEX.test(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID.",
        });
      }

      try {
        const orderResult = await pool.query(
          `
          SELECT *
          FROM public.orders
          WHERE id = $1
          LIMIT 1
          `,
          [id]
        );

        const order = orderResult.rows[0];

        if (!order) {
          return res.status(404).json({
            success: false,
            message: "Order not found.",
          });
        }

        const itemsResult = await pool.query(
          `
          SELECT *
          FROM public.order_items
          WHERE order_id = $1
          ORDER BY id
          `,
          [id]
        );

        let history = [];

        try {
          const historyResult = await pool.query(
            `
            SELECT
              id,
              from_status,
              to_status,
              payment_status,
              note,
              changed_by,
              changed_at
            FROM public.order_status_history
            WHERE order_id = $1
            ORDER BY changed_at, id
            `,
            [id]
          );

          history = historyResult.rows;
        } catch (historyError) {
          if (historyError.code !== "42P01") {
            throw historyError;
          }
        }

        return res.json({
          success: true,
          order,
          items: itemsResult.rows,
          history,
          allowedStatuses:
            STATUS_TRANSITIONS[order.status] || [],
        });
      } catch (error) {
        return respondError(res, error);
      }
    }
  );

  // SAVE ORDER, QUANTITIES AND STOCK
  app.put(
    "/api/admin/orders/:id",
    requireAdmin,
    async (req, res) => {
      const id = req.params.id;
      const body = req.body || {};

      const status = String(body.status || "");
      const adminNote = String(
        body.adminNote ?? ""
      ).trim();

      const items = body.items;

      const paymentStatusInput =
        body.paymentStatus === undefined
          ? null
          : String(body.paymentStatus);

      if (
        paymentStatusInput !== null &&
        !VALID_PAYMENT_STATUSES.has(paymentStatusInput)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment status.",
        });
      }

      // OPTIONAL DISCOUNT (taka amount)
      let discountInput = null;

      if (
        body.discount !== undefined &&
        body.discount !== null &&
        body.discount !== ""
      ) {
        discountInput = Number(body.discount);

        if (
          !Number.isFinite(discountInput) ||
          discountInput < 0 ||
          discountInput > 10000000
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid discount amount.",
          });
        }

        discountInput = Math.round(discountInput * 100) / 100;
      }

      // ACCOUNTING FIELDS (editable any time, also after courier booking)
      // courierCost: what the courier charged you ("" = use default rate)
      // returnCollected: money collected on a returned / partial order
      const readMoney = (value) => {
        const number = Number(value);
        return Number.isFinite(number) && number >= 0 && number <= 10000000
          ? Math.round(number * 100) / 100
          : NaN;
      };

      const courierCostProvided = body.courierCost !== undefined;
      const courierCostInput =
        body.courierCost === null || body.courierCost === ""
          ? null
          : courierCostProvided
            ? readMoney(body.courierCost)
            : undefined;

      const returnCollectedInput =
        body.returnCollected === undefined || body.returnCollected === ""
          ? undefined
          : readMoney(body.returnCollected);

      if (
        Number.isNaN(courierCostInput) ||
        Number.isNaN(returnCollectedInput)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid courier cost or collected amount.",
        });
      }

      // OPTIONAL CUSTOMER DETAILS UPDATE
      let customer = null;

      if (body.customer) {
        const text = (value) =>
          String(value ?? "").trim();

        customer = {
          name: text(body.customer.customerName),
          phone: text(body.customer.phone),
          district: text(body.customer.district),
          upazila: text(body.customer.upazila),
          address: text(body.customer.address),
        };

        if (
          customer.name.length < 2 ||
          customer.name.length > 150 ||
          !PHONE_REGEX.test(customer.phone) ||
          customer.district.length < 1 ||
          customer.district.length > 100 ||
          customer.upazila.length < 1 ||
          customer.upazila.length > 100 ||
          customer.address.length < 5 ||
          customer.address.length > 500
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Please check the customer information.",
          });
        }
      }

      if (
        !UUID_REGEX.test(id) ||
        !VALID_STATUSES.has(status) ||
        adminNote.length > 2000 ||
        !Array.isArray(items) ||
        items.length === 0 ||
        items.length > 100
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid order information.",
        });
      }

      const receivedIds = new Set();

      for (const item of items) {
        const itemId = String(item?.item_id || "");

        if (
          !UUID_REGEX.test(itemId) ||
          !Number.isSafeInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 100 ||
          receivedIds.has(itemId)
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid order item or quantity.",
          });
        }

        receivedIds.add(itemId);
      }

      let client;

      try {
        client = await pool.connect();
        await client.query("BEGIN");

        // LOCK ORDER TO PREVENT CONCURRENT CONFIRMATION
        const orderResult = await client.query(
          `
          SELECT *
          FROM public.orders
          WHERE id = $1
          FOR UPDATE
          `,
          [id]
        );

        const order = orderResult.rows[0];

        if (!order) {
          throw fail("Order not found.", 404);
        }

        const oldStatus = order.status;
        const bookingStatus =
          order.courier_booking_status || "not_booked";

        // A failed booking created no parcel, so the order stays editable
        const courierLocked =
          !["not_booked", "booking_failed"].includes(bookingStatus) ||
          Boolean(order.steadfast_consignment_id);

        const itemsResult = await client.query(
          `
          SELECT *
          FROM public.order_items
          WHERE order_id = $1
          ORDER BY id
          FOR UPDATE
          `,
          [id]
        );

        const currentItems = itemsResult.rows;

        if (
          currentItems.length !== items.length ||
          currentItems.some(
            (item) => !receivedIds.has(item.id)
          )
        ) {
          throw fail(
            "Order items have changed. Refresh the page.",
            409
          );
        }

        const requestedQuantities = new Map(
          items.map((item) => [
            item.item_id,
            item.quantity,
          ])
        );

        const quantityChanged =
          currentItems.some(
            (item) =>
              Number(item.quantity) !==
              requestedQuantities.get(item.id)
          );

        const statusChanged = status !== oldStatus;

        // COURIER-BOOKED ORDERS ARE LOCKED
        // Steadfast updates them automatically; by hand you can still
        // mark them shipped, delivered or returned (if sync is not possible).
        if (courierLocked && quantityChanged) {
          throw fail(
            "Courier booking has started. Quantity is locked.",
            409
          );
        }

        if (
          courierLocked &&
          statusChanged &&
          !["shipped", "delivered", "returned"].includes(status)
        ) {
          throw fail(
            "Courier booking has started. Only Shipped, Delivered or Returned can be set.",
            409
          );
        }

        // ONLY ALLOW SAFE MANUAL TRANSITIONS
        if (
          statusChanged &&
          !(STATUS_TRANSITIONS[oldStatus] || []).includes(status)
        ) {
          throw fail(
            `Status cannot change from ${oldStatus} to ${status}.`,
            409
          );
        }

        // CUSTOMER DETAILS
        const customerChanged =
          Boolean(customer) &&
          (
            customer.name !== order.customer_name ||
            customer.phone !== order.phone ||
            customer.district !== order.district ||
            customer.upazila !== order.upazila ||
            customer.address !== order.address
          );

        if (customerChanged) {
          if (courierLocked) {
            throw fail(
              "Courier booking has started. Customer details are locked.",
              409
            );
          }

          if (!CUSTOMER_EDITABLE_STATUSES.has(oldStatus)) {
            throw fail(
              "Customer details can only be edited before shipping.",
              409
            );
          }
        }

        // LOCK PRODUCT ROWS IN CONSISTENT ORDER
        const productIds = [
          ...new Set(
            currentItems
              .map((item) => item.product_id)
              .filter(Boolean)
          ),
        ].sort();

        const products = new Map();

        for (const productId of productIds) {
          const result = await client.query(
            `
            SELECT id, name, stock, cost_price
            FROM public.products
            WHERE id = $1
            FOR UPDATE
            `,
            [productId]
          );

          if (result.rows[0]) {
            products.set(
              productId,
              result.rows[0]
            );
          }
        }

        const oldDeducted =
          order.stock_deducted === true;

        const newDeducted =
          STOCK_HELD_STATUSES.has(status);

        if (
          quantityChanged &&
          !["pending", "confirmed"].includes(oldStatus)
        ) {
          throw fail(
            "Quantity editing is not allowed for this order.",
            409
          );
        }

        let subtotalCents = 0;

        // COLLECT NET INVENTORY CHANGES
        const stockChanges = new Map();

        for (const item of currentItems) {
          const oldQuantity = Number(item.quantity);
          const newQuantity =
            requestedQuantities.get(item.id);

          const priceCents = toCents(item.price);

          subtotalCents +=
            priceCents * newQuantity;

          const previousStockUse =
            oldDeducted ? oldQuantity : 0;

          const nextStockUse =
            newDeducted ? newQuantity : 0;

          const stockDelta =
            previousStockUse - nextStockUse;

          if (stockDelta !== 0) {
            if (!item.product_id) {
              throw fail(
                "Cannot adjust stock: the original product no longer exists.",
                409
              );
            }

            stockChanges.set(
              item.product_id,
              (stockChanges.get(item.product_id) || 0) +
                stockDelta
            );
          }
        }

        // VALIDATE STOCK BEFORE APPLYING CHANGES
        for (const [productId, delta] of stockChanges) {
          const product = products.get(productId);

          if (!product) {
            throw fail(
              "A referenced product no longer exists.",
              409
            );
          }

          const nextStock =
            Number(product.stock) + delta;

          if (
            !Number.isSafeInteger(nextStock) ||
            nextStock < 0
          ) {
            throw fail(
              `Insufficient stock for ${product.name}.`,
              409
            );
          }
        }

        // APPLY STOCK ADJUSTMENTS
        for (const [productId, delta] of stockChanges) {
          const updatedStock = await client.query(
            `
            UPDATE public.products
            SET
              stock = stock + $1,
              updated_at = NOW()
            WHERE id = $2
            RETURNING stock
            `,
            [delta, productId]
          );

          // STOCK IN / OUT LEDGER
          await client.query(
            `
            INSERT INTO public.stock_movements
              (product_id, change, stock_after, movement_type, reference_id, note, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            `,
            [
              productId,
              delta,
              updatedStock.rows[0].stock,
              delta < 0 ? "order_out" : "order_return",
              id,
              `Order #${String(id).slice(0, 8)} ${status}`,
              req.admin?.email || null,
            ]
          );
        }

        // UPDATE QUANTITIES
        for (const item of currentItems) {
          const quantity =
            requestedQuantities.get(item.id);

          if (quantity !== Number(item.quantity)) {
            await client.query(
              `
              UPDATE public.order_items
              SET quantity = $1
              WHERE id = $2
                AND order_id = $3
              `,
              [quantity, item.id, id]
            );
          }
        }

        const subtotal = subtotalCents / 100;

        // NEW DISTRICT MAY CHANGE DELIVERY CHARGE
        const deliveryCharge =
          customerChanged &&
          customer.district !== order.district
            ? deliveryFee(customer.district)
            : Number(order.delivery_charge);

        // DISCOUNT
        const oldDiscount = Number(order.discount || 0);
        const discount =
          discountInput === null ? oldDiscount : discountInput;
        const discountChanged = discount !== oldDiscount;

        if (discountChanged) {
          if (courierLocked) {
            throw fail(
              "Courier booking has started. Discount is locked.",
              409
            );
          }

          if (!CUSTOMER_EDITABLE_STATUSES.has(oldStatus)) {
            throw fail(
              "Discount can only be changed before shipping.",
              409
            );
          }
        }

        if (discount > subtotal + deliveryCharge) {
          throw fail(
            "Discount cannot be more than the order total.",
            400
          );
        }

        const total =
          Math.round(
            (subtotal + deliveryCharge - discount) * 100
          ) / 100;

        if (
          !Number.isFinite(total) ||
          total < 0
        ) {
          throw fail("Invalid calculated total.");
        }

        // COURIER COST & RETURN COLLECTION
        const courierCost =
          courierCostInput === undefined
            ? order.courier_cost
            : courierCostInput;

        const returnCollected =
          returnCollectedInput === undefined
            ? Number(order.return_collected || 0)
            : returnCollectedInput;

        if (returnCollected > 0 && status !== "returned") {
          throw fail(
            "Collected amount can only be added to returned orders.",
            400
          );
        }

        if (returnCollected > Number(order.total || 0)) {
          throw fail(
            "Collected amount cannot be more than the order total.",
            400
          );
        }

        const accountingChanged =
          String(courierCost ?? "") !== String(order.courier_cost ?? "") ||
          returnCollected !== Number(order.return_collected || 0);

        // PAYMENT STATUS
        // Cash on delivery is collected when the order is delivered.
        let paymentStatus =
          paymentStatusInput ?? order.payment_status ?? "unpaid";

        if (
          statusChanged &&
          status === "delivered" &&
          paymentStatus === "unpaid"
        ) {
          paymentStatus = "paid";
        }

        const paymentChanged =
          paymentStatus !== (order.payment_status || "unpaid");

        const final = customerChanged
          ? customer
          : {
              name: order.customer_name,
              phone: order.phone,
              district: order.district,
              upazila: order.upazila,
              address: order.address,
            };

        // UPDATE ORDER
        const updatedResult = await client.query(
          `
          UPDATE public.orders
          SET
            status = $1,
            admin_note = $2,
            subtotal = $3,
            total = $4,
            stock_deducted = $5,
            payment_status = $6,
            delivery_charge = $7,
            customer_name = $8,
            phone = $9,
            district = $10,
            upazila = $11,
            address = $12,
            paid_at = CASE
              WHEN $6 = 'paid' THEN COALESCE(paid_at, NOW())
              ELSE NULL
            END,
            delivered_at = CASE
              WHEN $1 = 'delivered' THEN COALESCE(delivered_at, NOW())
              ELSE delivered_at
            END,
            discount = $14,
            courier_cost = $15,
            return_collected = $16,
            updated_at = NOW()
          WHERE id = $13
          RETURNING *
          `,
          [
            status,
            adminNote,
            subtotal,
            total,
            newDeducted,
            paymentStatus,
            deliveryCharge,
            final.name,
            final.phone,
            final.district,
            final.upazila,
            final.address,
            id,
            discount,
            courierCost,
            returnCollected,
          ]
        );

        // SNAPSHOT PRODUCT COST WHEN STOCK IS TAKEN (for profit reports)
        if (newDeducted && !oldDeducted) {
          for (const item of currentItems) {
            const product = products.get(item.product_id);

            if (product) {
              await client.query(
                `
                UPDATE public.order_items
                SET unit_cost = $1
                WHERE id = $2
                `,
                [Number(product.cost_price || 0), item.id]
              );
            }
          }
        }

        // STATUS HISTORY
        if (
          statusChanged ||
          paymentChanged ||
          discountChanged ||
          (accountingChanged && returnCollected > 0)
        ) {
          const notes = [];

          if (discountChanged) {
            notes.push(`Discount ৳${discount}`);
          }

          if (returnCollected > 0 && accountingChanged) {
            notes.push(`Collected on return ৳${returnCollected}`);
          }

          if (paymentChanged) {
            notes.push(`Payment: ${paymentStatus}`);
          }

          if (quantityChanged) {
            notes.push("Quantity updated");
          }

          await client.query(
            `
            INSERT INTO public.order_status_history
              (order_id, from_status, to_status, payment_status, note, changed_by)
            VALUES ($1, $2, $3, $4, $5, $6)
            `,
            [
              id,
              statusChanged ? oldStatus : status,
              status,
              paymentStatus,
              notes.join(" · ") || null,
              req.admin?.email || null,
            ]
          );
        }

        await client.query("COMMIT");

        // A confirmed order means we spoke to this number on the phone:
        // the website account that placed it now owns the number.
        if (statusChanged && ["confirmed", "processing", "shipped", "delivered"].includes(status)) {
          await pool
            .query(
              `
              UPDATE public.customer_accounts a
              SET verified = true, updated_at = now()
              FROM public.orders o
              WHERE o.id = $1
                AND o.account_phone = a.phone
                AND a.verified = false
              `,
              [id]
            )
            .catch((verifyError) => console.error("Account verify error:", verifyError.message));
        }

        return res.json({
          success: true,
          message:
            statusChanged && status === "confirmed"
              ? "Order confirmed. Stock updated."
              : statusChanged &&
                  ["cancelled", "returned"].includes(status)
                ? `Order ${status}. Stock restored.`
                : statusChanged
                  ? `Order marked as ${status}.`
                  : "Order changes saved.",
          order: updatedResult.rows[0],
          courierBookingReady:
            status === "confirmed" &&
            bookingStatus === "not_booked" &&
            !order.steadfast_consignment_id,
        });
      } catch (error) {
        if (client) {
          await client
            .query("ROLLBACK")
            .catch(() => {});
        }

        return respondError(res, error);
      } finally {
        client?.release();
      }
    }
  );

  // DELETE AN ORDER COMPLETELY (test orders, mistakes)
  // The order disappears from every list and report. If its stock was
  // taken out, the stock goes back. A booked courier parcel blocks deleting.
  app.delete(
    "/api/admin/orders/:id",
    requireAdmin,
    async (req, res) => {
      const id = String(req.params.id || "");

      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return res.status(400).json({ success: false, message: "Invalid order ID." });
      }

      let client;

      try {
        client = await pool.connect();
        await client.query("BEGIN");

        const found = await client.query(
          `
          SELECT id, status, stock_deducted, steadfast_consignment_id
          FROM public.orders
          WHERE id = $1
          FOR UPDATE
          `,
          [id]
        );

        const order = found.rows[0];
        if (!order) throw fail("Order not found.", 404);

        // A booked parcel: the admin must confirm it is already cancelled
        // or deleted in Steadfast
        const parcelConfirmed =
          req.query?.parcelRemoved === "1" || req.body?.parcelRemoved === true;

        if (order.steadfast_consignment_id && !parcelConfirmed) {
          throw fail(
            "This order has a Steadfast parcel. Cancel or delete the parcel in Steadfast first, then confirm it here.",
            409
          );
        }

        let restored = 0;

        if (order.stock_deducted === true) {
          const items = await client.query(
            `
            SELECT product_id, SUM(quantity)::int AS quantity
            FROM public.order_items
            WHERE order_id = $1 AND product_id IS NOT NULL
            GROUP BY product_id
            ORDER BY product_id
            `,
            [id]
          );

          for (const item of items.rows) {
            const updated = await client.query(
              `
              UPDATE public.products
              SET stock = stock + $1, updated_at = NOW()
              WHERE id = $2
              RETURNING stock
              `,
              [item.quantity, item.product_id]
            );

            if (!updated.rows[0]) continue;
            restored += item.quantity;

            await client.query(
              `
              INSERT INTO public.stock_movements
                (product_id, change, stock_after, movement_type, reference_id, note, created_by)
              VALUES ($1, $2, $3, 'order_return', $4, $5, $6)
              `,
              [
                item.product_id,
                item.quantity,
                updated.rows[0].stock,
                id,
                `Order #${id.slice(0, 8)} deleted`,
                req.admin?.email || null,
              ]
            );
          }
        }

        // Items, history and customer links go with it (ON DELETE CASCADE)
        await client.query("DELETE FROM public.orders WHERE id = $1", [id]);

        await client.query("COMMIT");

        return res.json({ success: true, deleted: id, stockRestored: restored });
      } catch (error) {
        if (client) {
          await client.query("ROLLBACK").catch(() => {});
        }

        // Another table still points at this order
        if (error.code === "23503") {
          return res.status(409).json({
            success: false,
            message: "This order is linked to other records and cannot be deleted.",
          });
        }

        return respondError(res, error);
      } finally {
        client?.release();
      }
    }
  );
}
