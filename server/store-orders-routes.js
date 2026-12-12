
import {
  registerAdminOrderRoutes,
} from "./admin-order-routes.js";

export function registerStoreOrderRoutes(
  app,
  sql,
  requireAdmin
) {
  // PUBLIC PRODUCTS
  app.get(
    "/api/store/products",
    async (req, res, next) => {
      try {
        const products = await sql`
          SELECT
            id,
            name,
            category,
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
            is_best_seller,
            created_at,
            updated_at
          FROM public.products
          WHERE is_active = true
          ORDER BY (stock > 0) DESC, created_at DESC
        `;

        // Customers never see the real stock count.
        // The store only needs to know the most a customer can order.
        const MAX_ORDER_QUANTITY = 20;

        res.json({
          success: true,
          products: products.map((product) => ({
            ...product,
            stock: Math.max(
              0,
              Math.min(
                Number(product.stock) || 0,
                MAX_ORDER_QUANTITY
              )
            ),
          })),
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // ADMIN ORDERS LIST
  app.get(
    "/api/admin/orders",
    requireAdmin,
    async (req, res, next) => {
      try {
        const orders = await sql`
          SELECT
            o.*,
            COALESCE(
              (
                SELECT SUM(oi.quantity)::int
                FROM public.order_items oi
                WHERE oi.order_id = o.id
              ),
              0
            ) AS quantity,
            (
              SELECT array_agg(DISTINCT oi.product_id::text)
              FROM public.order_items oi
              WHERE oi.order_id = o.id AND oi.product_id IS NOT NULL
            ) AS product_ids
          FROM public.orders o
          ORDER BY o.created_at DESC
          LIMIT 500
        `;

        res.json({
          success: true,
          orders,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  // ORDER DETAILS AND STOCK MANAGEMENT
  // Use the existing PostgreSQL pool from Express app.
  // Pool is supplied through app.locals.
  if (!app.locals.dbPool) {
    throw new Error(
      "SI Shop PostgreSQL pool is not registered."
    );
  }

  registerAdminOrderRoutes(
    app,
    app.locals.dbPool,
    requireAdmin
  );
}
