
export function registerAdminProductRoutes(
  app,
  sql,
  requireAdmin
) {
  // VALIDATE PRODUCT DATA
  function clean(body) {
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw new Error("Invalid product data");
    }

    const getText = (field, max = 500) =>
      String(body[field] ?? "").trim().slice(0, max);

    const name = getText("name", 200);
    const slug = getText("slug", 200);
    const price = Number(body.price);
    const regularPrice = Number(body.regular_price);
    const stock = Number(body.stock);

    if (!name || !slug) {
      throw new Error("Product name and slug are required");
    }

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isFinite(regularPrice) ||
      regularPrice < 0
    ) {
      throw new Error("Invalid product price");
    }

    if (!Number.isSafeInteger(stock) || stock < 0) {
      throw new Error("Invalid product stock");
    }

    const galleryUrls = body.gallery_urls;

    if (
      !Array.isArray(galleryUrls) ||
      galleryUrls.length > 4
    ) {
      throw new Error("Invalid gallery images");
    }

    const imageUrl = getText("image_url", 2048);

    const cleanGallery = galleryUrls.map((url) => {
      if (typeof url !== "string") {
        throw new Error("Invalid gallery image URL");
      }

      return url.trim();
    });

    const imageUrls = [imageUrl, ...cleanGallery];

    if (
      imageUrls.some(
        (url) =>
          url.length > 2048 ||
          /^data:/i.test(url)
      )
    ) {
      throw new Error(
        "Only existing image URLs are supported"
      );
    }

    if (
      imageUrls.some(
        (url) =>
          url &&
          !/^https:\/\//i.test(url) &&
          !url.startsWith("/")
      )
    ) {
      throw new Error(
        "Image URLs must use HTTPS or relative paths"
      );
    }

    const description = getText("description", 100000);

    if (
      /src\s*=\s*["']data:image\//i.test(description)
    ) {
      throw new Error(
        "Embedded image uploads are not ready"
      );
    }

    // OPTIONAL INVENTORY FIELDS (null = keep current value)
    const optionalNumber = (field, integer = false) => {
      if (body[field] === undefined || body[field] === null || body[field] === "") {
        return null;
      }

      const value = Number(body[field]);

      if (
        !Number.isFinite(value) ||
        value < 0 ||
        (integer && !Number.isSafeInteger(value))
      ) {
        throw new Error(`Invalid ${field.replaceAll("_", " ")}`);
      }

      return value;
    };

    return {
      costPrice: optionalNumber("cost_price"),
      lowStockThreshold: optionalNumber("low_stock_threshold", true),
      name,
      slug,
      price,
      regularPrice,
      stock,
      shortDescription: getText("short_description", 3000),
      description,
      imageUrl,
      galleryUrls: cleanGallery,
      isActive: body.is_active === true,
      isFeatured: body.is_featured === true,
      isBestSeller: body.is_best_seller === true,
    };
  }

  // CONVERT JAVASCRIPT ARRAY TO POSTGRES TEXT ARRAY
  function toPgTextArray(values) {
    return (
      "{" +
      values
        .map(
          (value) =>
            '"' +
            value
              .replace(/\\/g, "\\\\")
              .replace(/"/g, '\\"') +
            '"'
        )
        .join(",") +
      "}"
    );
  }

  // DATABASE ERROR RESPONSE
  function report(res, error) {
    if (error?.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Product slug already exists",
      });
    }

    if (error?.code === "23503" || error?.code === "23001") {
      return res.status(409).json({
        success: false,
        message: "This product is linked to an order. Set it to inactive to hide it from the shop and keep its order history.",
      });
    }

    console.error("Neon product API error:", error);

    return res.status(500).json({
      success: false,
      message: "Product operation failed",
    });
  }

  // GET ALL ADMIN PRODUCTS
  app.get(
    "/api/admin/products",
    requireAdmin,
    async (req, res) => {
      try {
        const products = await sql`
          SELECT *
          FROM public.products
          ORDER BY created_at DESC
        `;

        return res.json({
          success: true,
          products,
        });
      } catch (error) {
        return report(res, error);
      }
    }
  );

  // CREATE PRODUCT
  app.post(
    "/api/admin/products",
    requireAdmin,
    async (req, res) => {
      let p;

      try {
        p = clean(req.body);
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      try {
        const galleryArray = toPgTextArray(p.galleryUrls);

        const [product] = await sql`
          WITH created AS (
          INSERT INTO public.products (
            cost_price,
            low_stock_threshold,
            name,
            slug,
            price,
            regular_price,
            stock,
            short_description,
            description,
            image_url,
            gallery_urls,
            is_active,
            is_featured,
            is_best_seller
          )
          VALUES (
            ${p.costPrice ?? 0},
            ${p.lowStockThreshold ?? 5},
            ${p.name},
            ${p.slug},
            ${p.price},
            ${p.regularPrice},
            ${p.stock},
            ${p.shortDescription},
            ${p.description},
            ${p.imageUrl},
            ${galleryArray}::text[],
            ${p.isActive},
            ${p.isFeatured},
            ${p.isBestSeller}
          )
          RETURNING *
          ),
          opening AS (
            INSERT INTO public.stock_movements
              (product_id, change, stock_after, movement_type, note, created_by)
            SELECT id, stock, stock, 'opening', 'Opening stock', ${req.admin?.email || null}
            FROM created
          )
          SELECT * FROM created
        `;

        return res.status(201).json({
          success: true,
          product,
        });
      } catch (error) {
        return report(res, error);
      }
    }
  );

  // UPDATE PRODUCT
  app.put(
    "/api/admin/products/:id",
    requireAdmin,
    async (req, res) => {
      let p;

      const productId = String(req.params.id || "");

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          productId
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid product ID",
        });
      }

      try {
        p = clean(req.body);
      } catch (error) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }

      try {
        const galleryArray = toPgTextArray(p.galleryUrls);

        const [product] = await sql`
          WITH previous AS (
            SELECT id, stock
            FROM public.products
            WHERE id = ${productId}
          ),
          updated AS (
          UPDATE public.products
          SET
            cost_price = COALESCE(${p.costPrice}, cost_price),
            low_stock_threshold = COALESCE(${p.lowStockThreshold}, low_stock_threshold),
            name = ${p.name},
            slug = ${p.slug},
            price = ${p.price},
            regular_price = ${p.regularPrice},
            stock = ${p.stock},
            short_description = ${p.shortDescription},
            description = ${p.description},
            image_url = ${p.imageUrl},
            gallery_urls = ${galleryArray}::text[],
            is_active = ${p.isActive},
            is_featured = ${p.isFeatured},
            is_best_seller = ${p.isBestSeller},
            updated_at = NOW()
          WHERE id = ${productId}
          RETURNING *
          ),
          logged AS (
            INSERT INTO public.stock_movements
              (product_id, change, stock_after, movement_type, note, created_by)
            SELECT u.id, u.stock - pr.stock, u.stock, 'manual_edit',
              'Stock edited in product form', ${req.admin?.email || null}
            FROM updated u
            JOIN previous pr ON pr.id = u.id
            WHERE u.stock <> pr.stock
          )
          SELECT * FROM updated
        `;

        if (!product) {
          return res.status(404).json({
            success: false,
            message: "Product not found",
          });
        }

        return res.json({
          success: true,
          product,
        });
      } catch (error) {
        return report(res, error);
      }
    }
  );

  // DELETE PRODUCT
  app.delete(
    "/api/admin/products/:id",
    requireAdmin,
    async (req, res) => {
      const productId = String(req.params.id || "");

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          productId
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid product ID",
        });
      }

      try {
        const remove = sql`DELETE FROM public.products WHERE id = ${productId} RETURNING id`;
        let result;
        if (req.body?.confirmed === true) {
          const results = await sql.transaction([
            sql`SELECT id FROM public.products WHERE id = ${productId} FOR UPDATE`,
            sql`UPDATE public.order_items SET product_id = NULL WHERE product_id = ${productId}`,
            remove,
          ]);
          result = results[2];
        } else {
          result = await remove;
        }

        if (!result.length) {
          return res.status(404).json({
            success: false,
            message: "Product not found",
          });
        }

        return res.json({
          success: true,
        });
      } catch (error) {
        return report(res, error);
      }
    }
  );
}
