
import crypto from "crypto";
import { applyCourierStatus } from "./courier-sync.js";
import { clearTrackingCache } from "./parcel-tracking.js";

export function registerSteadfastWebhookRoutes(app, pool) {
  app.post(
    "/api/webhooks/steadfast",
    async (req, res) => {
      try {
        // 1. CHECK CONFIGURATION
        const token = process.env.STEADFAST_WEBHOOK_TOKEN;

        if (!token) {
          return res.status(503).json({
            success: false,
            message: "Webhook configuration missing.",
          });
        }

        // 2. BEARER AUTHENTICATION
        const authorization =
          req.get("Authorization") || "";

        const expectedAuth = Buffer.from(`Bearer ${token}`);
        const receivedAuth = Buffer.from(authorization);

        if (
          receivedAuth.length !== expectedAuth.length ||
          !crypto.timingSafeEqual(
            expectedAuth,
            receivedAuth
          )
        ) {
          return res.status(401).json({
            success: false,
            message: "Invalid webhook authentication.",
          });
        }

        // 3. READ RAW BODY
        const rawBody = req.rawBody;

        if (!Buffer.isBuffer(rawBody)) {
          return res.status(400).json({
            success: false,
            message: "Webhook request body missing.",
          });
        }

        // 4. PARSE JSON
        let event;

        try {
          event = JSON.parse(rawBody.toString("utf8"));
        } catch {
          return res.status(400).json({
            success: false,
            message: "Invalid JSON payload.",
          });
        }

        // 5. EVENT TYPE
        const notificationType = String(
          event.notification_type || ""
        ).toLowerCase();

        // A new tracking step (rider assigned, reached hub ...):
        // save it and let the next page view fetch fresh steps.
        if (notificationType === "tracking_update") {
          const trackInvoice = event.invoice == null ? "" : String(event.invoice).trim().slice(0, 255);
          const key = crypto.createHash("sha256").update(rawBody).digest("hex");

          await pool.query(
            `
            INSERT INTO public.steadfast_webhook_events
              (idempotency_key, notification_type, payload)
            VALUES ($1, $2, $3)
            ON CONFLICT (idempotency_key) DO NOTHING
            `,
            [key, notificationType, JSON.stringify(event)]
          ).catch((error) => console.error("Tracking webhook save error:", error.message));

          if (trackInvoice) clearTrackingCache(trackInvoice);

          return res.status(200).json({ success: true, message: "Tracking update received." });
        }

        if (notificationType !== "delivery_status") {
          return res.status(400).json({
            success: false,
            message: "Unsupported notification type.",
          });
        }

        // 6. IDENTIFY ORDER
        const consignmentId =
          event.consignment_id == null
            ? null
            : String(event.consignment_id).trim();

        const invoice =
          event.invoice == null
            ? null
            : String(event.invoice).trim();

        if (!consignmentId && !invoice) {
          return res.status(400).json({
            success: false,
            message: "Consignment ID or invoice required.",
          });
        }

        if (
          consignmentId &&
          !/^\d+$/.test(consignmentId)
        ) {
          return res.status(400).json({
            success: false,
            message: "Invalid consignment ID.",
          });
        }

        if (invoice && invoice.length > 255) {
          return res.status(400).json({
            success: false,
            message: "Invalid invoice.",
          });
        }

        // 7. VALIDATE DELIVERY STATUS
        const status = String(
          event.status || ""
        ).trim().toLowerCase();

        // Steadfast sends many statuses (pending, hold, in_review,
        // delivered, partial_delivered, cancelled, *_approval_pending ...)
        if (!/^[a-z_]{1,60}$/.test(status)) {
          return res.status(400).json({
            success: false,
            message: "Invalid delivery status.",
          });
        }

        // 8. IDEMPOTENCY
        const suppliedKey =
          req.get("Idempotency-Key") || "";

        const idempotencyKey = suppliedKey.trim()
          ? suppliedKey.trim()
          : crypto
              .createHash("sha256")
              .update(rawBody)
              .digest("hex");

        if (idempotencyKey.length > 255) {
          return res.status(400).json({
            success: false,
            message: "Invalid idempotency key.",
          });
        }

        let client;
        let transactionStarted = false;

        try {
          client = await pool.connect();

          await client.query("BEGIN");
          transactionStarted = true;

          // 9. SAVE EVENT
          const inserted = await client.query(
            `
            INSERT INTO public.steadfast_webhook_events
              (idempotency_key, notification_type, payload)
            VALUES ($1, $2, $3)
            ON CONFLICT (idempotency_key) DO NOTHING
            RETURNING id
            `,
            [
              idempotencyKey,
              notificationType,
              JSON.stringify(event),
            ]
          );

          // 10. DUPLICATE PROTECTION
          if (!inserted.rows.length) {
            await client.query("COMMIT");
            transactionStarted = false;

            return res.status(200).json({
              success: true,
              duplicate: true,
              message: "Duplicate webhook ignored.",
            });
          }

          // 11. SAFE TEST MODE
          // Never modify real orders in test mode.
          if (event.test === true) {
            await client.query("COMMIT");
            transactionStarted = false;

            console.log(
              "Steadfast SAFE TEST event received:",
              {
                notificationType,
                consignmentId,
                invoice,
              }
            );

            return res.status(200).json({
              success: true,
              testMode: true,
              orderUpdated: false,
              message:
                "Test webhook logged. No order was modified.",
            });
          }

          // 12. UPDATE REAL ORDER
          // Consignment ID has priority. Invoice is used when it is absent.
          // Status, payment, stock, courier charge and collected amount
          // are all updated automatically.
          const result = await applyCourierStatus(
            client,
            consignmentId ? { consignmentId } : { invoice },
            {
              status,
              codAmount: event.cod_amount,
              deliveryCharge: event.delivery_charge,
            }
          );

          const updated = { rows: [{ id: result.orderId }] };
          if (invoice) clearTrackingCache(invoice);

          // 13. COMMIT
          await client.query("COMMIT");
          transactionStarted = false;

          console.log(
            "Steadfast webhook processed:",
            {
              orderId: updated.rows[0].id,
              notificationType,
              status,
            }
          );

          return res.status(200).json({
            success: true,
            message: "Webhook processed successfully.",
            orderId: updated.rows[0].id,
            deliveryStatus: status,
            orderStatus: result.to,
          });

        } catch (error) {
          if (client && transactionStarted) {
            await client.query("ROLLBACK").catch(() => {});
          }

          console.error(
            "Steadfast webhook error:",
            error.message
          );

          return res.status(500).json({
            success: false,
            message: "Webhook processing failed.",
          });

        } finally {
          client?.release();
        }

      } catch (error) {
        console.error(
          "Steadfast webhook request error:",
          error.message
        );

        return res.status(500).json({
          success: false,
          message: "Internal webhook error.",
        });
      }
    }
  );
}
