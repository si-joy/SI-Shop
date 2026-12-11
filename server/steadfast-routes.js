
import { applyCourierStatus, markOrderShipped } from "./courier-sync.js";

const STEADFAST_BASE_URL =
  "https://portal.packzy.com/api/v1";

function getCredentials() {
  const apiKey = process.env.STEADFAST_API_KEY;
  const secretKey = process.env.STEADFAST_SECRET_KEY;

  if (!apiKey || !secretKey) {
    throw new Error("Steadfast credentials are missing.");
  }

  return {
    "Api-Key": apiKey,
    "Secret-Key": secretKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function parseResponse(response) {
  return response.json().catch(() => null);
}

export function registerSteadfastRoutes(
  app,
  pool,
  requireAdmin
) {
  // CHECK STEADFAST CONNECTION
  app.get(
    "/api/admin/steadfast/connection",
    requireAdmin,
    async (req, res) => {
      try {
        const headers = getCredentials();

        const pingResponse = await fetch(
          `${STEADFAST_BASE_URL}/ping`,
          {
            method: "GET",
            signal: AbortSignal.timeout(15000),
          }
        );

        if (!pingResponse.ok) {
          return res.status(502).json({
            success: false,
            connected: false,
            message: "Steadfast API is unavailable.",
          });
        }

        const balanceResponse = await fetch(
          `${STEADFAST_BASE_URL}/get_balance`,
          {
            headers,
            signal: AbortSignal.timeout(15000),
          }
        );

        const balance = await parseResponse(
          balanceResponse
        );

        if (!balanceResponse.ok) {
          return res.status(502).json({
            success: false,
            connected: false,
            message: "Steadfast authentication failed.",
          });
        }

        return res.json({
          success: true,
          connected: true,
          message: "Steadfast API connected successfully.",
          provider: "Steadfast",
          balance,
        });
      } catch (error) {
        console.error(
          "Steadfast connection error:",
          error.message
        );

        return res.status(503).json({
          success: false,
          connected: false,
          message: "Steadfast connection failed.",
        });
      }
    }
  );

  // BOOK ONE CONFIRMED ORDER
  app.post(
    "/api/admin/steadfast/orders/:id/book",
    requireAdmin,
    async (req, res) => {
      const orderId = req.params.id;

      const UUID_REGEX =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      if (!UUID_REGEX.test(orderId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID.",
        });
      }

      let client;
      let order;
      let items;
      let invoice;

      // RESERVE ORDER BEFORE CALLING COURIER
      try {
        client = await pool.connect();

        await client.query("BEGIN");

        const orderResult = await client.query(
          `
          SELECT *
          FROM public.orders
          WHERE id = $1
          FOR UPDATE
          `,
          [orderId]
        );

        order = orderResult.rows[0];

        if (!order) {
          throw Object.assign(
            new Error("Order not found."),
            { status: 404 }
          );
        }

        if (!["confirmed", "processing"].includes(order.status)) {
          throw Object.assign(
            new Error(
              "Only confirmed or processing orders can be booked."
            ),
            { status: 409 }
          );
        }

        if (order.delivery_method === "self") {
          throw Object.assign(
            new Error(
              "This order is set to self delivery. Switch it to Steadfast first."
            ),
            { status: 409 }
          );
        }

        // A definite failure (wrong address etc.) may be booked again
        if (
          !["not_booked", "booking_failed"].includes(
            order.courier_booking_status || "not_booked"
          ) ||
          order.steadfast_consignment_id
        ) {
          throw Object.assign(
            new Error(
              "This order has already been booked or a booking attempt is in progress. Duplicate booking prevented."
            ),
            { status: 409 }
          );
        }

        const name = String(
          order.customer_name || ""
        ).trim();

        const phone = String(
          order.phone || ""
        ).trim();

        const address = [
          order.address,
          order.upazila,
          order.district,
        ]
          .filter(Boolean)
          .join(", ")
          .trim();

        if (
          !name ||
          name.length > 100 ||
          !phone ||
          !/^\+?\d{10,14}$/.test(phone.replace(/[\s-]/g, "")) ||
          !address ||
          address.length > 250
        ) {
          throw Object.assign(
            new Error(
              "Customer name, valid phone and complete delivery address are required."
            ),
            { status: 400 }
          );
        }

        const itemsResult = await client.query(
          `
          SELECT product_name, quantity, price
          FROM public.order_items
          WHERE order_id = $1
          ORDER BY id
          `,
          [orderId]
        );

        items = itemsResult.rows;

        if (!items.length) {
          throw Object.assign(
            new Error("Order has no products."),
            { status: 400 }
          );
        }

        invoice = `LUM-${order.id}`;

        const codAmount =
          String(order.payment_status).toLowerCase() === "paid"
            ? 0
            : Number(order.total);

        if (
          !Number.isFinite(codAmount) ||
          codAmount < 0
        ) {
          throw Object.assign(
            new Error("Invalid COD amount."),
            { status: 400 }
          );
        }

        // ATOMIC BOOKING LOCK
        await client.query(
          `
          UPDATE public.orders
          SET
            courier_name = 'Steadfast',
            courier_invoice = $1,
            courier_booking_status = 'booking',
            courier_error = NULL,
            updated_at = NOW()
          WHERE id = $2
          `,
          [invoice, orderId]
        );

        await client.query("COMMIT");
      } catch (error) {
        if (client) {
          await client.query("ROLLBACK").catch(() => {});
        }

        console.error(
          "Steadfast booking preparation:",
          error.message
        );

        return res.status(error.status || 500).json({
          success: false,
          message:
            error.status
              ? error.message
              : "Unable to prepare courier booking.",
        });
      } finally {
        client?.release();
      }

      // CREATE STEADFAST PARCEL
      const payload = {
        invoice,
        recipient_name: order.customer_name.trim(),
        recipient_phone: order.phone.trim(),
        recipient_address: [
          order.address,
          order.upazila,
          order.district,
        ]
          .filter(Boolean)
          .join(", ")
          .slice(0, 250),

        cod_amount:
          String(order.payment_status).toLowerCase() === "paid"
            ? 0
            : Number(order.total),

        item_description: items
          .map(
            (item) =>
              `${item.product_name} x ${item.quantity}`
          )
          .join(", ")
          .slice(0, 500),

        delivery_type: 0,
      };

      let providerResponse;
      let providerData;

      try {
        providerResponse = await fetch(
          `${STEADFAST_BASE_URL}/create_order`,
          {
            method: "POST",
            headers: getCredentials(),
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(30000),
          }
        );

        providerData = await parseResponse(
          providerResponse
        );
      } catch (error) {
        console.error(
          "Steadfast booking request error:",
          error.message
        );

        // REQUEST OUTCOME MAY BE UNKNOWN.
        // NEVER AUTOMATICALLY BOOK AGAIN.
        await pool.query(
          `
          UPDATE public.orders
          SET
            courier_booking_status = 'booking_unknown',
            courier_error = $1,
            updated_at = NOW()
          WHERE id = $2
          `,
          [
            "Booking outcome unknown. Check Steadfast merchant panel before retrying.",
            orderId,
          ]
        );

        return res.status(503).json({
          success: false,
          bookingStatus: "booking_unknown",
          message:
            "Booking response could not be confirmed. Check Steadfast before retrying.",
        });
      }

      const consignment =
        providerData?.consignment;

      const bookingSuccessful =
        providerResponse.ok &&
        Number(providerData?.status) === 200 &&
        consignment?.consignment_id &&
        consignment?.tracking_code;

      if (!bookingSuccessful) {
        const definiteFailure =
          providerResponse.status >= 400 &&
          providerResponse.status < 500;

        const bookingStatus =
          definiteFailure
            ? "booking_failed"
            : "booking_unknown";

        const errorMessage = String(
          providerData?.message ||
            "Steadfast booking could not be confirmed."
        ).slice(0, 1000);

        await pool.query(
          `
          UPDATE public.orders
          SET
            courier_booking_status = $1,
            courier_error = $2,
            updated_at = NOW()
          WHERE id = $3
          `,
          [bookingStatus, errorMessage, orderId]
        );

        return res.status(
          definiteFailure ? 502 : 503
        ).json({
          success: false,
          bookingStatus,
          message: errorMessage,
          providerStatus: providerResponse.status,
        });
      }

      // SAVE SUCCESSFUL CONSIGNMENT
      try {
        const saved = await pool.query(
          `
          UPDATE public.orders
          SET
            courier_booking_status = 'booked',
            courier_name = 'Steadfast',
            courier_invoice = $1,
            steadfast_consignment_id = $2,
            steadfast_tracking_code = $3,
            courier_booked_at = NOW(),
            courier_error = NULL,
            updated_at = NOW()
          WHERE id = $4
            AND courier_booking_status = 'booking'
          RETURNING id
          `,
          [
            invoice,
            consignment.consignment_id,
            consignment.tracking_code,
            orderId,
          ]
        );

        if (!saved.rows.length) {
          throw new Error(
            "Consignment could not be saved to the order."
          );
        }

        // ORDER MOVES TO SHIPPED AUTOMATICALLY
        const shipClient = await pool.connect();

        try {
          await shipClient.query("BEGIN");
          await markOrderShipped(shipClient, orderId);
          await shipClient.query("COMMIT");
        } catch (shipError) {
          await shipClient.query("ROLLBACK").catch(() => {});
          console.error("Mark shipped error:", shipError.message);
        } finally {
          shipClient.release();
        }

        return res.json({
          success: true,
          message: "Steadfast parcel booked successfully.",
          orderId,
          invoice,
          consignmentId:
            consignment.consignment_id,
          trackingCode:
            consignment.tracking_code,
          courierStatus: consignment.status,
        });
      } catch (error) {
        console.error(
          "Steadfast database save error:",
          error.message
        );

        // PARCEL MAY ALREADY EXIST AT STEADFAST.
        // DO NOT CREATE ANOTHER ONE.
        await pool.query(
          `
          UPDATE public.orders
          SET
            courier_booking_status = 'booking_unknown',
            courier_error = $1,
            updated_at = NOW()
          WHERE id = $2
          `,
          [
            "Parcel may have been created, but saving its details failed. Check Steadfast before retrying.",
            orderId,
          ]
        ).catch(() => {});

        return res.status(500).json({
          success: false,
          bookingStatus: "booking_unknown",
          message:
            "Parcel may be booked. Verify in Steadfast before any retry.",
        });
      }
    }
  );

  // ===========================================================
  // SYNC DELIVERY STATUS FROM STEADFAST
  // Works on localhost too (webhooks need a public website).
  // ===========================================================
  async function syncOne(order) {
    const response = await fetch(
      `${STEADFAST_BASE_URL}/status_by_cid/${encodeURIComponent(order.steadfast_consignment_id)}`,
      {
        headers: getCredentials(),
        signal: AbortSignal.timeout(20000),
      }
    );

    const data = await parseResponse(response);
    const courierStatus = String(data?.delivery_status || "").toLowerCase();

    if (!response.ok || !courierStatus) {
      throw Object.assign(
        new Error(data?.message || "Steadfast did not return a status."),
        { status: 502 }
      );
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      const result = await applyCourierStatus(
        client,
        { orderId: order.id },
        { status: courierStatus }
      );
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  app.post(
    "/api/admin/steadfast/orders/:id/sync",
    requireAdmin,
    async (req, res) => {
      try {
        const found = await pool.query(
          "SELECT id, steadfast_consignment_id FROM public.orders WHERE id = $1",
          [req.params.id]
        );

        const order = found.rows[0];

        if (!order?.steadfast_consignment_id) {
          return res.status(400).json({
            success: false,
            message: "This order is not booked in Steadfast.",
          });
        }

        const result = await syncOne(order);

        return res.json({
          success: true,
          ...result,
          message: result.changed
            ? `Steadfast: ${result.courierStatus}. Order marked ${result.to}.`
            : `Steadfast status: ${result.courierStatus}. No change needed.`,
        });
      } catch (error) {
        console.error("Steadfast sync error:", error.message);

        return res.status(error.status || 500).json({
          success: false,
          message: error.status ? error.message : "Unable to sync with Steadfast.",
        });
      }
    }
  );

  // SYNC ALL ACTIVE BOOKED ORDERS (max 60 per click)
  app.post(
    "/api/admin/steadfast/sync",
    requireAdmin,
    async (req, res) => {
      try {
        const orders = await pool.query(`
          SELECT id, steadfast_consignment_id
          FROM public.orders
          WHERE steadfast_consignment_id IS NOT NULL
            AND status IN ('confirmed', 'processing', 'shipped')
          ORDER BY courier_last_checked_at NULLS FIRST
          LIMIT 60
        `);

        const summary = { checked: 0, updated: 0, failed: 0, changes: [] };

        for (const order of orders.rows) {
          try {
            const result = await syncOne(order);
            summary.checked += 1;

            if (result.changed) {
              summary.updated += 1;
              summary.changes.push(result);
            }
          } catch (error) {
            summary.failed += 1;
            console.error("Steadfast sync failed:", order.id, error.message);
          }

          // Be gentle with the Steadfast API
          await new Promise((resolve) => setTimeout(resolve, 300));
        }

        return res.json({
          success: true,
          ...summary,
          message: `Checked ${summary.checked} parcel(s), updated ${summary.updated}${summary.failed ? `, ${summary.failed} failed` : ""}.`,
        });
      } catch (error) {
        console.error("Steadfast bulk sync error:", error.message);

        return res.status(500).json({
          success: false,
          message: "Unable to sync with Steadfast.",
        });
      }
    }
  );
}
