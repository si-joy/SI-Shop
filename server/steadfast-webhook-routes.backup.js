
import crypto from "crypto";

export function registerSteadfastWebhookRoutes(app, pool) {
  app.post(
    "/api/webhooks/steadfast",
    async (req, res) => {
      const token = process.env.STEADFAST_WEBHOOK_TOKEN;

      if (!token) {
        return res.status(503).json({
          success: false,
          message: "Webhook configuration missing.",
        });
      }

      // BEARER TOKEN AUTHENTICATION
      const authorization = req.get("Authorization") || "";
      const expectedAuth = Buffer.from(`Bearer ${token}`);
      const receivedAuth = Buffer.from(authorization);

      if (
        receivedAuth.length !== expectedAuth.length ||
        !crypto.timingSafeEqual(expectedAuth, receivedAuth)
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid webhook authentication.",
        });
      }

      // READ ORIGINAL REQUEST BODY
      const rawBody = req.rawBody;

      if (!rawBody || !Buffer.isBuffer(rawBody)) {
        return res.status(400).json({
          success: false,
          message: "Webhook request body missing.",
        });
      }

      let event;

      try {
        event = JSON.parse(rawBody.toString("utf8"));
      } catch {
        return res.status(400).json({
          success: false,
          message: "Invalid JSON payload.",
        });
      }

      const notificationType = String(
        event.notification_type || ""
      ).toLowerCase();

      const supportedTypes = [
        "delivery_status",
        "tracking_update",
      ];

      if (!supportedTypes.includes(notificationType)) {
        return res.status(400).json({
          success: false,
          message: "Unsupported notification type.",
        });
      }

      const consignmentId =
        event.consignment_id == null
          ? null
          : String(event.consignment_id);

      const invoice =
        event.invoice == null
          ? null
          : String(event.invoice).trim();

      if (
        !consignmentId &&
        !invoice
      ) {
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

      let status = String(
        event.status || ""
      ).toLowerCase();

      if (notificationType === "delivery_status") {
        const allowedStatuses = [
          "pending",
          "delivered",
          "partial_delivered",
          "cancelled",
          "unknown",
        ];

        if (!allowedStatuses.includes(status)) {
          return res.status(400).json({
            success: false,
            message: "Invalid delivery status.",
          });
        }
      }

      if (
        notificationType === "tracking_update" &&
        !event.tracking_message
      ) {
        return res.status(400).json({
          success: false,
          message: "Tracking message missing.",
        });
      }

      // AUTOMATIC IDEMPOTENCY
      // Uses provider key when supplied.
      // Otherwise hashes the exact payload.
      const suppliedKey =
        req.get("Idempotency-Key");

      const idempotencyKey = suppliedKey
        ? suppliedKey.trim()
        : crypto
            .createHash("sha256")
            .update(rawBody)
            .digest("hex");

      if (
        !idempotencyKey ||
        idempotencyKey.length > 255
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid idempotency key.",
        });
      }

      let client;

      try {
        client = await pool.connect();

        await client.query("BEGIN");

        // SAVE WEBHOOK EVENT ONCE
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

        if (!inserted.rows.length) {
          await client.query("COMMIT");

          return res.status(200).json({
            success: true,
            duplicate: true,
            message: "Duplicate webhook ignored.",
          });
        }

        // FIND AND UPDATE MATCHING ORDER
        let updated;

        if (notificationType === "delivery_status") {
          updated = await client.query(
            `
            UPDATE public.orders
            SET
              courier_delivery_status = $1,
              courier_last_checked_at = NOW(),
              courier_error = NULL,
              updated_at = NOW()
            WHERE
              (
                $2::bigint IS NOT NULL
                AND steadfast_consignment_id = $2::bigint
              )
              OR
              (
                $3::text IS NOT NULL
                AND courier_invoice = $3
              )
            RETURNING id
            `,
            [
              status,
              consignmentId,
              invoice,
            ]
          );
        }

        // TRACKING UPDATE
        if (notificationType === "tracking_update") {
          updated = await client.query(
            `
            UPDATE public.orders
            SET
              courier_last_checked_at = NOW(),
              updated_at = NOW()
            WHERE
              (
                $1::bigint IS NOT NULL
                AND steadfast_consignment_id = $1::bigint
              )
              OR
              (
                $2::text IS NOT NULL
                AND courier_invoice = $2
              )
            RETURNING id
            `,
            [
              consignmentId,
              invoice,
            ]
          );
        }

        if (!updated || !updated.rows.length) {
          throw new Error("Matching order not found.");
        }

        await client.query("COMMIT");

        console.log(
          `Steadfast webhook processed: ${notificationType}`,
          {
            consignmentId,
            invoice,
            status:
              notificationType === "delivery_status"
                ? status
                : undefined,
          }
        );

        return res.status(200).json({
          success: true,
          message: "Webhook processed successfully.",
          notificationType,
        });

      } catch (error) {
        if (client) {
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
    }
  );
}
