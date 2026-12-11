// LUMISO INVENTORY, PURCHASE & SUPPLIER API
// Every stock change is written to public.stock_movements.

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const ADJUSTMENT_REASONS = new Set([
  "damaged",
  "lost",
  "count_correction",
  "gift_sample",
  "other",
]);

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function text(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

function money(value, label) {
  const number = Number(value || 0);

  if (!Number.isFinite(number) || number < 0 || number > 100000000) {
    throw fail(`Invalid ${label}.`);
  }

  return Math.round(number * 100) / 100;
}

function respond(res, error, fallback) {
  if (["42P01", "42703"].includes(error.code)) {
    return res.status(500).json({
      success: false,
      message: "Database update required. Run: npm run migrate",
    });
  }

  if (!error.status) {
    console.error("Inventory API error:", error);
  }

  return res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : fallback,
  });
}

function cleanSupplier(body = {}) {
  const supplier = {
    name: text(body.name, 150),
    phone: text(body.phone, 30),
    address: text(body.address, 500),
    note: text(body.note, 1000),
    isActive: body.is_active !== false,
  };

  if (supplier.name.length < 2) {
    throw fail("Supplier name is required.");
  }

  return supplier;
}

export function registerInventoryRoutes(app, pool, requireAdmin) {
  // =========================================================
  // INVENTORY OVERVIEW
  // =========================================================
  app.get("/api/admin/inventory", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          p.id,
          p.name,
          p.slug,
          p.image_url,
          p.price,
          p.cost_price,
          p.stock,
          p.low_stock_threshold,
          p.is_active,
          COALESCE(r.reserved, 0)::int AS reserved,
          m.last_movement_at
        FROM public.products p
        LEFT JOIN (
          -- Pending orders do not deduct stock yet, but they will need it
          SELECT oi.product_id, SUM(oi.quantity) AS reserved
          FROM public.order_items oi
          JOIN public.orders o ON o.id = oi.order_id
          WHERE o.status = 'pending'
          GROUP BY oi.product_id
        ) r ON r.product_id = p.id
        LEFT JOIN (
          SELECT product_id, MAX(created_at) AS last_movement_at
          FROM public.stock_movements
          GROUP BY product_id
        ) m ON m.product_id = p.id
        ORDER BY (p.stock <= p.low_stock_threshold) DESC, p.name
      `);

      const products = result.rows;

      const summary = products.reduce(
        (sum, product) => {
          const stock = Number(product.stock);
          sum.totalUnits += stock;
          sum.stockCostValue += stock * Number(product.cost_price);
          sum.stockSaleValue += stock * Number(product.price);

          if (stock <= 0) sum.outOfStock += 1;
          else if (stock <= Number(product.low_stock_threshold)) sum.lowStock += 1;

          return sum;
        },
        { totalUnits: 0, stockCostValue: 0, stockSaleValue: 0, lowStock: 0, outOfStock: 0 }
      );

      return res.json({ success: true, products, summary });
    } catch (error) {
      return respond(res, error, "Unable to load inventory.");
    }
  });

  // =========================================================
  // STOCK MOVEMENTS (IN / OUT HISTORY)
  // =========================================================
  app.get("/api/admin/stock-movements", requireAdmin, async (req, res) => {
    const productId = text(req.query.product_id, 64);

    if (productId && !UUID_REGEX.test(productId)) {
      return res.status(400).json({ success: false, message: "Invalid product." });
    }

    try {
      const result = await pool.query(
        `
        SELECT
          m.*,
          p.name AS product_name
        FROM public.stock_movements m
        LEFT JOIN public.products p ON p.id = m.product_id
        WHERE ($1::uuid IS NULL OR m.product_id = $1::uuid)
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 300
        `,
        [productId || null]
      );

      return res.json({ success: true, movements: result.rows });
    } catch (error) {
      return respond(res, error, "Unable to load stock history.");
    }
  });

  // =========================================================
  // MANUAL STOCK ADJUSTMENT
  // =========================================================
  app.post("/api/admin/stock-adjustments", requireAdmin, async (req, res) => {
    const body = req.body || {};
    const productId = text(body.product_id, 64);
    const change = Number(body.change);
    const reason = text(body.reason, 40);
    const note = text(body.note, 500);

    if (
      !UUID_REGEX.test(productId) ||
      !Number.isSafeInteger(change) ||
      change === 0 ||
      Math.abs(change) > 100000 ||
      !ADJUSTMENT_REASONS.has(reason)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid quantity and reason.",
      });
    }

    let client;

    try {
      client = await pool.connect();
      await client.query("BEGIN");

      const productResult = await client.query(
        "SELECT id, name, stock FROM public.products WHERE id = $1 FOR UPDATE",
        [productId]
      );

      const product = productResult.rows[0];

      if (!product) throw fail("Product not found.", 404);

      const nextStock = Number(product.stock) + change;

      if (nextStock < 0) {
        throw fail(`Only ${product.stock} in stock for ${product.name}.`, 409);
      }

      await client.query(
        "UPDATE public.products SET stock = $1, updated_at = NOW() WHERE id = $2",
        [nextStock, productId]
      );

      await client.query(
        `
        INSERT INTO public.stock_movements
          (product_id, change, stock_after, movement_type, note, created_by)
        VALUES ($1, $2, $3, 'adjustment', $4, $5)
        `,
        [
          productId,
          change,
          nextStock,
          [reason.replaceAll("_", " "), note].filter(Boolean).join(" · "),
          req.admin?.email || null,
        ]
      );

      await client.query("COMMIT");

      return res.json({
        success: true,
        message: `Stock updated. ${product.name}: ${nextStock}`,
        stock: nextStock,
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return respond(res, error, "Unable to adjust stock.");
    } finally {
      client?.release();
    }
  });

  // =========================================================
  // SUPPLIERS
  // =========================================================
  app.get("/api/admin/suppliers", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          s.*,
          COUNT(pu.id)::int AS purchase_count,
          COALESCE(SUM(pu.total_cost), 0) AS total_purchased,
          to_char(MAX(pu.purchase_date), 'YYYY-MM-DD') AS last_purchase_date
        FROM public.suppliers s
        LEFT JOIN public.purchases pu ON pu.supplier_id = s.id
        GROUP BY s.id
        ORDER BY s.is_active DESC, s.name
      `);

      return res.json({ success: true, suppliers: result.rows });
    } catch (error) {
      return respond(res, error, "Unable to load suppliers.");
    }
  });

  app.post("/api/admin/suppliers", requireAdmin, async (req, res) => {
    try {
      const s = cleanSupplier(req.body);

      const result = await pool.query(
        `
        INSERT INTO public.suppliers (name, phone, address, note, is_active)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        `,
        [s.name, s.phone, s.address, s.note, s.isActive]
      );

      return res.status(201).json({ success: true, supplier: result.rows[0] });
    } catch (error) {
      return respond(res, error, "Unable to save supplier.");
    }
  });

  app.put("/api/admin/suppliers/:id", requireAdmin, async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid supplier." });
    }

    try {
      const s = cleanSupplier(req.body);

      const result = await pool.query(
        `
        UPDATE public.suppliers
        SET name = $1, phone = $2, address = $3, note = $4,
            is_active = $5, updated_at = NOW()
        WHERE id = $6
        RETURNING *
        `,
        [s.name, s.phone, s.address, s.note, s.isActive, req.params.id]
      );

      if (!result.rows[0]) throw fail("Supplier not found.", 404);

      return res.json({ success: true, supplier: result.rows[0] });
    } catch (error) {
      return respond(res, error, "Unable to save supplier.");
    }
  });

  // =========================================================
  // PURCHASES
  // =========================================================
  app.get("/api/admin/purchases", requireAdmin, async (req, res) => {
    try {
      const purchases = await pool.query(`
        SELECT
          pu.*,
          to_char(pu.purchase_date, 'YYYY-MM-DD') AS purchase_date,
          COALESCE(s.name, pu.supplier_name) AS supplier_display_name,
          COUNT(pi.id)::int AS item_count,
          COALESCE(SUM(pi.quantity), 0)::int AS total_units
        FROM public.purchases pu
        LEFT JOIN public.suppliers s ON s.id = pu.supplier_id
        LEFT JOIN public.purchase_items pi ON pi.purchase_id = pu.id
        GROUP BY pu.id, s.name
        ORDER BY pu.purchase_date DESC, pu.created_at DESC
        LIMIT 500
      `);

      return res.json({ success: true, purchases: purchases.rows });
    } catch (error) {
      return respond(res, error, "Unable to load purchases.");
    }
  });

  app.get("/api/admin/purchases/:id", requireAdmin, async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid purchase." });
    }

    try {
      const purchase = await pool.query(
        `
        SELECT
          pu.*,
          to_char(pu.purchase_date, 'YYYY-MM-DD') AS purchase_date,
          COALESCE(s.name, pu.supplier_name) AS supplier_display_name
        FROM public.purchases pu
        LEFT JOIN public.suppliers s ON s.id = pu.supplier_id
        WHERE pu.id = $1
        `,
        [req.params.id]
      );

      if (!purchase.rows[0]) throw fail("Purchase not found.", 404);

      const items = await pool.query(
        "SELECT * FROM public.purchase_items WHERE purchase_id = $1 ORDER BY product_name",
        [req.params.id]
      );

      return res.json({ success: true, purchase: purchase.rows[0], items: items.rows });
    } catch (error) {
      return respond(res, error, "Unable to load purchase.");
    }
  });

  // NEW PURCHASE: adds stock and updates average cost price
  app.post("/api/admin/purchases", requireAdmin, async (req, res) => {
    const body = req.body || {};
    let client;

    try {
      const supplierId = text(body.supplier_id, 64) || null;
      const purchaseDate = text(body.purchase_date, 10) || new Date().toISOString().slice(0, 10);
      const invoiceNo = text(body.invoice_no, 100);
      const note = text(body.note, 1000);
      const otherCost = money(body.other_cost, "other cost");
      const items = body.items;

      if (supplierId && !UUID_REGEX.test(supplierId)) throw fail("Invalid supplier.");
      if (!DATE_REGEX.test(purchaseDate)) throw fail("Invalid purchase date.");

      if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
        throw fail("Add at least one product.");
      }

      const seen = new Set();

      const cleanItems = items.map((item) => {
        const productId = text(item?.product_id, 64);
        const quantity = Number(item?.quantity);
        const unitCost = money(item?.unit_cost, "unit cost");

        if (
          !UUID_REGEX.test(productId) ||
          seen.has(productId) ||
          !Number.isSafeInteger(quantity) ||
          quantity < 1 ||
          quantity > 100000
        ) {
          throw fail("Check product, quantity and cost for each row.");
        }

        seen.add(productId);
        return { productId, quantity, unitCost };
      });

      const itemsCost =
        Math.round(
          cleanItems.reduce((sum, item) => sum + item.quantity * item.unitCost * 100, 0)
        ) / 100;

      const totalCost = Math.round((itemsCost + otherCost) * 100) / 100;

      client = await pool.connect();
      await client.query("BEGIN");

      let supplierName = null;

      if (supplierId) {
        const supplier = await client.query(
          "SELECT name FROM public.suppliers WHERE id = $1",
          [supplierId]
        );

        if (!supplier.rows[0]) throw fail("Supplier not found.", 404);
        supplierName = supplier.rows[0].name;
      }

      const purchaseResult = await client.query(
        `
        INSERT INTO public.purchases
          (supplier_id, supplier_name, purchase_date, invoice_no,
           items_cost, other_cost, total_cost, note, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
        `,
        [
          supplierId,
          supplierName,
          purchaseDate,
          invoiceNo,
          itemsCost,
          otherCost,
          totalCost,
          note,
          req.admin?.email || null,
        ]
      );

      const purchase = purchaseResult.rows[0];

      // Lock products in a consistent order to avoid deadlocks
      const sorted = [...cleanItems].sort((a, b) => a.productId.localeCompare(b.productId));

      for (const item of sorted) {
        const productResult = await client.query(
          "SELECT id, name, stock, cost_price FROM public.products WHERE id = $1 FOR UPDATE",
          [item.productId]
        );

        const product = productResult.rows[0];
        if (!product) throw fail("A selected product no longer exists.", 409);

        const oldStock = Math.max(Number(product.stock), 0);
        const newStock = Number(product.stock) + item.quantity;

        // Weighted average cost of old stock + new purchase.
        // If the old cost was never entered (0), use the new purchase cost.
        const averageCost =
          oldStock > 0 && Number(product.cost_price) > 0
            ? (oldStock * Number(product.cost_price) + item.quantity * item.unitCost) /
              (oldStock + item.quantity)
            : item.unitCost;

        await client.query(
          `
          UPDATE public.products
          SET stock = $1, cost_price = $2, updated_at = NOW()
          WHERE id = $3
          `,
          [newStock, Math.round(averageCost * 100) / 100, item.productId]
        );

        await client.query(
          `
          INSERT INTO public.purchase_items
            (purchase_id, product_id, product_name, quantity, unit_cost)
          VALUES ($1, $2, $3, $4, $5)
          `,
          [purchase.id, item.productId, product.name, item.quantity, item.unitCost]
        );

        await client.query(
          `
          INSERT INTO public.stock_movements
            (product_id, change, stock_after, movement_type, reference_id, note, created_by)
          VALUES ($1, $2, $3, 'purchase', $4, $5, $6)
          `,
          [
            item.productId,
            item.quantity,
            newStock,
            purchase.id,
            `Purchase${supplierName ? ` from ${supplierName}` : ""}${invoiceNo ? ` · ${invoiceNo}` : ""}`,
            req.admin?.email || null,
          ]
        );
      }

      await client.query("COMMIT");

      return res.status(201).json({
        success: true,
        message: "Purchase saved. Stock updated.",
        purchase,
      });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return respond(res, error, "Unable to save purchase.");
    } finally {
      client?.release();
    }
  });
}
