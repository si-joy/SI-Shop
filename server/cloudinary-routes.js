
import cloudinary from "cloudinary";

const cloud = cloudinary.v2;

export function registerCloudinaryRoutes(
  app,
  requireAdmin
) {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME;

  const apiKey =
    process.env.CLOUDINARY_API_KEY;

  const apiSecret =
    process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary credentials are missing"
    );
  }

  // SECURE ADMIN IMAGE UPLOAD SIGNATURE
  app.post(
    "/api/admin/cloudinary-signature",
    requireAdmin,
    (req, res) => {
      try {
        const timestamp = Math.floor(
          Date.now() / 1000
        );

        const folder = "si-shop/products";

        const signature = cloud.utils.api_sign_request(
          {
            folder,
            timestamp,
          },
          apiSecret
        );

        return res.json({
          success: true,
          cloudName,
          apiKey,
          timestamp,
          folder,
          signature,
        });
      } catch (error) {
        console.error(
          "Cloudinary signature error:",
          error.message
        );

        return res.status(500).json({
          success: false,
          message: "Unable to prepare image upload",
        });
      }
    }
  );
}
