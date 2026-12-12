
import { randomUUID } from "node:crypto";
import rateLimit from "express-rate-limit";
import { deliveryFee } from "./delivery.js";
import { isPhoneBlocked } from "./customer-routes.js";
import { notifyNewOrder } from "./notify-order.js";
import { sendPurchase } from "./meta-capi.js";

const PHONE_REGEX = /^01[3-9][0-9]{8}$/;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;


export function registerCheckoutRoutes(app, pool) {
  // CUSTOMER'S OWN ORDER (for invoice download)
  // Only the browser session that placed the order can read it.
  app.get("/api/store/orders/:id", async (req, res) => {
    const orderId = String(req.params.id || "");
    const customerId = req.session?.customerId || null;
    const accountPhone = req.session?.accountPhone || null;

    if (!UUID_REGEX.test(orderId) || (!customerId && !accountPhone)) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found.",
      });
    }

    try {
      const orderResult = await pool.query(
        `
        SELECT
          o.id, o.customer_name, o.phone, o.district, o.upazila,
          o.address, o.subtotal, o.delivery_charge, o.total,
          COALESCE(o.discount, 0) AS discount,
          o.payment_method, o.payment_status, o.status, o.created_at
        FROM public.orders o
        WHERE o.id = $1
          AND (
            o.account_phone = $3
            OR (
              o.phone = $3
              AND EXISTS (
                SELECT 1 FROM public.customer_accounts a
                WHERE a.phone = $3 AND a.verified
              )
            )
            OR EXISTS (
              SELECT 1 FROM public.si_shop_customer_orders co
              WHERE co.order_id = o.id AND co.customer_id = $2
            )
          )
        LIMIT 1
        `,
        [orderId, customerId, accountPhone]
      );

      const order = orderResult.rows[0];

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Invoice not found.",
        });
      }

      const items = await pool.query(
        `
        SELECT id, product_name, price, quantity
        FROM public.order_items
        WHERE order_id = $1
        ORDER BY id
        `,
        [orderId]
      );

      return res.json({
        success: true,
        order,
        items: items.rows,
      });
    } catch (error) {
      console.error("Customer invoice error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to load invoice.",
      });
    }
  });

  const checkoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message:
        "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
    },
  });

  app.post(
    "/api/store/checkout",
    checkoutLimiter,
    async (req, res) => {
      const body = req.body || {};

      const orderId = String(body.requestId || "");
      const customerName = String(
        body.customerName || ""
      ).trim();

      const phone = String(body.phone || "").trim();
      const district = String(
        body.district || ""
      ).trim();

      const upazila = String(
        body.upazila || ""
      ).trim();

      const address = String(
        body.address || ""
      ).trim();

      const items = body.items;

      // CUSTOMER VALIDATION
      if (
        !UUID_REGEX.test(orderId) ||
        customerName.length < 2 ||
        customerName.length > 150 ||
        !PHONE_REGEX.test(phone) ||
        district.length < 1 ||
        district.length > 100 ||
        upazila.length < 1 ||
        upazila.length > 100 ||
        address.length < 5 ||
        address.length > 500
      ) {
        return res.status(400).json({
          success: false,
          message:
            "ডেলিভারির তথ্য ঠিকমতো দেওয়া হয়েছে কিনা দেখে নিন।",
        });
      }

      // CART VALIDATION
      if (
        !Array.isArray(items) ||
        items.length < 1 ||
        items.length > 30
      ) {
        return res.status(400).json({
          success: false,
          message: "কার্টের প্রোডাক্টে সমস্যা আছে। কার্ট আপডেট করে আবার চেষ্টা করুন।",
        });
      }

      const ids = new Set();

      for (const item of items) {
        const id = String(item?.product_id || "");

        if (
          !UUID_REGEX.test(id) ||
          !Number.isSafeInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 100 ||
          ids.has(id)
        ) {
          return res.status(400).json({
            success: false,
            message: "কার্টে ভুল বা একই প্রোডাক্ট দুইবার আছে।",
          });
        }

        ids.add(id);
      }

      // CUSTOMER ID BELONGS TO BROWSER SESSION
      if (!req.session.customerId) {
        req.session.customerId = randomUUID();
      }

      const customerId = req.session.customerId;

      // Ensure session is persisted before responding.
      let client;

      try {
        client = await pool.connect();
        await client.query("BEGIN");

        // BLOCKED CUSTOMERS (fake / repeated returns) cannot order
        if (await isPhoneBlocked(client, phone)) {
          const error = new Error(
            "এই নম্বর থেকে অর্ডার নেওয়া যাচ্ছে না। অনুগ্রহ করে আমাদের সাথে যোগাযোগ করুন।"
          );
          error.status = 403;
          throw error;
        }

        // CHECK EXISTING ORDER REQUEST
        const duplicate = await client.query(
          `
          SELECT
            o.id,
            o.subtotal,
            o.delivery_charge,
            o.total,
            o.status
          FROM public.orders o
          JOIN public.si_shop_customer_orders co
            ON co.order_id = o.id
          WHERE o.id = $1
            AND co.customer_id = $2
          LIMIT 1
          `,
          [orderId, customerId]
        );

        if (duplicate.rowCount) {
          await client.query("COMMIT");

          const existing = duplicate.rows[0];

          return res.json({
            success: true,
            orderId: existing.id,
            subtotal: Number(existing.subtotal),
            deliveryCharge: Number(
              existing.delivery_charge
            ),
            total: Number(existing.total),
            paymentMethod: "cod",
            status: existing.status,
          });
        }

        let subtotalCents = 0;
        const verified = [];

        // LOCK PRODUCTS IN CONSISTENT ORDER
        const sorted = [...items].sort((a, b) =>
          a.product_id.localeCompare(b.product_id)
        );

        for (const item of sorted) {
          const result = await client.query(
            `
            SELECT
              id,
              name,
              slug,
              price,
              stock,
              is_active
            FROM public.products
            WHERE id = $1
            FOR UPDATE
            `,
            [item.product_id]
          );

          const product = result.rows[0];

          if (!product || !product.is_active) {
            const error = new Error(
              "একটি প্রোডাক্ট এখন আর পাওয়া যাচ্ছে না।"
            );

            error.status = 400;
            throw error;
          }

          if (
            Number(product.stock) < item.quantity
          ) {
            const error = new Error(
              `${product.name} স্টকে যথেষ্ট নেই।`
            );

            error.status = 409;
            throw error;
          }

          const unitPrice = Number(product.price);

          if (
            !Number.isFinite(unitPrice) ||
            unitPrice < 0
          ) {
            throw new Error(
              "Invalid database product price."
            );
          }

          subtotalCents +=
            Math.round(unitPrice * 100) *
            item.quantity;

          verified.push({
            product,
            quantity: item.quantity,
            unitPrice,
          });
        }

        const subtotal = subtotalCents / 100;

        const deliveryCharge =
          deliveryFee(district);

        const total = subtotal + deliveryCharge;

        // CREATE / UPDATE CURRENT SESSION CUSTOMER
        await client.query(
          `
          INSERT INTO public.si_shop_customers
            (id, name, phone)
          VALUES ($1, $2, $3)
          ON CONFLICT (id)
          DO UPDATE SET
            name = EXCLUDED.name,
            phone = EXCLUDED.phone
          `,
          [customerId, customerName, phone]
        );

        // SAVE ORDER
        await client.query(
          `
          INSERT INTO public.orders (
            id,
            customer_name,
            phone,
            district,
            upazila,
            address,
            subtotal,
            delivery_charge,
            total,
            payment_method,
            payment_status,
            status,
            stock_deducted
          )
          VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9,
            'cod', 'unpaid', 'pending', false
          )
          `,
          [
            orderId,
            customerName,
            phone,
            district,
            upazila,
            address,
            subtotal,
            deliveryCharge,
            total,
          ]
        );

        // SAVE ORDER ITEMS
        for (const item of verified) {
          await client.query(
            `
            INSERT INTO public.order_items (
              order_id,
              product_id,
              product_name,
              product_slug,
              price,
              quantity
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            `,
            [
              orderId,
              item.product.id,
              item.product.name,
              item.product.slug,
              item.unitPrice,
              item.quantity,
            ]
          );
        }

        // FIRST STATUS HISTORY ENTRY
        // Savepoint keeps checkout working even before `npm run migrate`.
        await client.query("SAVEPOINT order_history");

        try {
          await client.query(
            `
            INSERT INTO public.order_status_history
              (order_id, from_status, to_status, payment_status, note, changed_by)
            VALUES ($1, NULL, 'pending', 'unpaid', 'Order placed by customer', 'customer')
            `,
            [orderId]
          );

          await client.query("RELEASE SAVEPOINT order_history");
        } catch (historyError) {
          await client.query("ROLLBACK TO SAVEPOINT order_history");

          if (historyError.code !== "42P01") {
            throw historyError;
          }
        }

        // LINK ORDER TO THE LOGGED-IN ACCOUNT (same phone only)
        if (req.session.accountPhone && req.session.accountPhone === phone) {
          await client.query("SAVEPOINT account_link");
          try {
            await client.query(
              `UPDATE public.orders SET account_phone = $2 WHERE id = $1`,
              [orderId, phone]
            );
            await client.query("RELEASE SAVEPOINT account_link");
          } catch (linkError) {
            await client.query("ROLLBACK TO SAVEPOINT account_link");
            if (linkError.code !== "42703") throw linkError;
          }
        }

        // LINK ORDER TO CUSTOMER SESSION
        await client.query(
          `
          INSERT INTO public.si_shop_customer_orders
            (customer_id, order_id)
          VALUES ($1, $2)
          `,
          [customerId, orderId]
        );

        await client.query("COMMIT");

        // Email the shop owner (runs in the background, never blocks the order)
        notifyNewOrder(pool, orderId);

        // Meta Conversions API: Purchase (also runs in the background)
        sendPurchase(req, {
          id: orderId,
          total,
          phone,
          customerName,
          district,
          upazila,
          items: verified.map((item) => ({
            id: item.product.id,
            quantity: item.quantity,
            price: item.unitPrice,
          })),
        });

        return res.status(201).json({
          success: true,
          orderId,
          subtotal,
          deliveryCharge,
          total,
          paymentMethod: "cod",
          status: "pending",
        });
      } catch (error) {
        if (client) {
          await client
            .query("ROLLBACK")
            .catch(() => {});
        }

        // SAFELY HANDLE REPEATED REQUEST
        if (error.code === "23505") {
          try {
            const existing = await pool.query(
              `
              SELECT
                o.id,
                o.subtotal,
                o.delivery_charge,
                o.total,
                o.status
              FROM public.orders o
              JOIN public.si_shop_customer_orders co
                ON co.order_id = o.id
              WHERE o.id = $1
                AND co.customer_id = $2
              LIMIT 1
              `,
              [orderId, customerId]
            );

            if (existing.rowCount) {
              const order = existing.rows[0];

              return res.json({
                success: true,
                orderId: order.id,
                subtotal: Number(order.subtotal),
                deliveryCharge: Number(
                  order.delivery_charge
                ),
                total: Number(order.total),
                paymentMethod: "cod",
                status: order.status,
              });
            }
          } catch (lookupError) {
            console.error(
              "Checkout duplicate lookup error:",
              lookupError
            );
          }

          return res.status(409).json({
            success: false,
            message:
              "এই অর্ডারটি আগেই পাঠানো হয়েছে।",
          });
        }

        console.error(
          "Neon checkout error:",
          error
        );

        return res
          .status(error.status || 500)
          .json({
            success: false,
            message: error.status
              ? error.message
              : "অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।",
          });
      } finally {
        client?.release();
      }
    }
  );
}
