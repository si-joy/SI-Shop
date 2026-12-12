// LUMISO EXPENSES, AD COSTS & PROFIT REPORT API

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const EXPENSE_CATEGORIES = [
  "ads",
  "delivery",
  "packaging",
  "salary",
  "rent",
  "utilities",
  "other",
];

// Orders that count as sales
const SALE_STATUSES = {
  confirmed: ["confirmed", "processing", "shipped", "delivered"],
  delivered: ["delivered"],
};

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function respond(res, error, fallback) {
  if (["42P01", "42703"].includes(error.code)) {
    return res.status(500).json({
      success: false,
      message: "Database update required. Run: npm run migrate",
    });
  }

  if (!error.status) console.error("Finance API error:", error);

  return res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : fallback,
  });
}

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

function cleanExpense(body = {}) {
  const expenseDate = String(body.expense_date || "").trim();
  const category = String(body.category || "").trim();
  const amount = Number(body.amount);
  const productId = String(body.product_id || "").trim() || null;
  const platform = String(body.platform || "").trim().slice(0, 50) || null;
  const note = String(body.note || "").trim().slice(0, 500) || null;

  const endDate = String(body.end_date || "").trim() || null;

  if (!DATE_REGEX.test(expenseDate)) throw fail("Please select a valid date.");
  if (endDate && (!DATE_REGEX.test(endDate) || endDate < expenseDate)) {
    throw fail("End date must be on or after the start date.");
  }
  if (endDate && (new Date(endDate) - new Date(expenseDate)) / 86400000 > 92) {
    throw fail("Please enter at most 3 months at once.");
  }
  if (!EXPENSE_CATEGORIES.includes(category)) throw fail("Please select a category.");
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
    throw fail("Please enter a valid amount.");
  }
  if (productId && !UUID_REGEX.test(productId)) throw fail("Invalid product.");

  return {
    expenseDate,
    endDate,
    category,
    amount: round(amount),
    productId,
    platform: category === "ads" ? platform : null,
    note,
  };
}

// Date range from query (defaults to the last 30 days)
function readRange(query) {
  const today = new Date().toISOString().slice(0, 10);
  const from = DATE_REGEX.test(query.from || "") ? query.from : null;
  const to = DATE_REGEX.test(query.to || "") ? query.to : today;

  const start =
    from ||
    new Date(new Date(to).getTime() - 29 * 86400000).toISOString().slice(0, 10);

  if (start > to) throw fail("Start date must be before end date.");

  const days = (new Date(to) - new Date(start)) / 86400000;
  if (days > 366) throw fail("Please select one year or less.");

  return { from: start, to };
}

function eachDay(from, to) {
  const days = [];
  for (
    let day = new Date(`${from}T00:00:00Z`);
    day <= new Date(`${to}T00:00:00Z`);
    day = new Date(day.getTime() + 86400000)
  ) {
    days.push(day.toISOString().slice(0, 10));
  }
  return days;
}

export const DEFAULT_COURIER_COSTS = {
  insideDhaka: 60,
  outsideDhaka: 110,
  returnCharge: 0,
  codPercent: 1,
};

export async function getCourierCosts(pool) {
  const result = await pool.query(
    "SELECT value FROM public.si_shop_settings WHERE key = 'courier_costs'"
  );
  return { ...DEFAULT_COURIER_COSTS, ...(result.rows[0]?.value || {}) };
}

const isDhaka = (district) => {
  const value = String(district || "").trim().toLowerCase();
  return value === "dhaka" || value === "ঢাকা";
};

// What the courier charges you for one order
export function courierCostFor(order, rates) {
  const base =
    order.courier_cost !== null && order.courier_cost !== undefined
      ? Number(order.courier_cost)
      : order.delivery_method === "self"
        ? 0
        : isDhaka(order.district)
        ? rates.insideDhaka
        : rates.outsideDhaka;

  return base;
}

export function registerFinanceRoutes(app, pool, requireAdmin) {
  // =========================================================
  // LAST AD COST ENTRY (so you know which days are missing)
  // =========================================================
  app.get("/api/admin/expenses/last", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          e.product_id,
          COALESCE(p.name, 'General / whole page') AS product_name,
          to_char(MAX(e.expense_date), 'YYYY-MM-DD') AS last_date
        FROM public.expenses e
        LEFT JOIN public.products p ON p.id = e.product_id
        WHERE e.category = 'ads'
        GROUP BY e.product_id, p.name
        ORDER BY MAX(e.expense_date) DESC
      `);

      return res.json({
        success: true,
        lastDate: result.rows[0]?.last_date || null,
        byProduct: result.rows,
      });
    } catch (error) {
      return respond(res, error, "Unable to load last ad cost.");
    }
  });

  // =========================================================
  // COURIER COST SETTINGS
  // =========================================================
  app.get("/api/admin/settings/courier-costs", requireAdmin, async (req, res) => {
    try {
      return res.json({ success: true, settings: await getCourierCosts(pool) });
    } catch (error) {
      return respond(res, error, "Unable to load settings.");
    }
  });

  app.put("/api/admin/settings/courier-costs", requireAdmin, async (req, res) => {
    try {
      const body = req.body || {};
      const read = (key, max) => {
        const value = Number(body[key]);
        if (!Number.isFinite(value) || value < 0 || value > max) {
          throw fail("Please enter valid courier charges.");
        }
        return round(value);
      };

      const settings = {
        insideDhaka: read("insideDhaka", 10000),
        outsideDhaka: read("outsideDhaka", 10000),
        returnCharge: read("returnCharge", 10000),
        codPercent: read("codPercent", 10),
      };

      await pool.query(
        `
        INSERT INTO public.si_shop_settings (key, value, updated_at)
        VALUES ('courier_costs', $1::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `,
        [JSON.stringify(settings)]
      );

      return res.json({ success: true, settings, message: "Courier charges saved." });
    } catch (error) {
      return respond(res, error, "Unable to save settings.");
    }
  });

  // =========================================================
  // EXPENSES (including ad costs)
  // =========================================================
  app.get("/api/admin/expenses", requireAdmin, async (req, res) => {
    try {
      const { from, to } = readRange(req.query);
      const category = EXPENSE_CATEGORIES.includes(req.query.category)
        ? req.query.category
        : null;

      const result = await pool.query(
        `
        SELECT
          e.id, e.category, e.amount, e.product_id, e.platform,
          e.note, e.created_by, e.created_at,
          to_char(e.expense_date, 'YYYY-MM-DD') AS expense_date,
          p.name AS product_name
        FROM public.expenses e
        LEFT JOIN public.products p ON p.id = e.product_id
        WHERE e.expense_date BETWEEN $1 AND $2
          AND ($3::text IS NULL OR e.category = $3)
        ORDER BY e.expense_date DESC, e.created_at DESC
        `,
        [from, to, category]
      );

      return res.json({ success: true, from, to, expenses: result.rows });
    } catch (error) {
      return respond(res, error, "Unable to load expenses.");
    }
  });

  app.post("/api/admin/expenses", requireAdmin, async (req, res) => {
    try {
      const e = cleanExpense(req.body);

      // Several days at once: split the total equally, one row per day,
      // so daily reports stay correct. Leftover paisa goes to the last day.
      const days = e.endDate ? eachDay(e.expenseDate, e.endDate) : [e.expenseDate];
      const totalPaisa = Math.round(e.amount * 100);
      const perDay = Math.floor(totalPaisa / days.length);
      const note =
        days.length > 1
          ? [e.note, `Split from ৳${e.amount} for ${e.expenseDate} to ${e.endDate}`].filter(Boolean).join(" · ")
          : e.note;

      const client = await pool.connect();
      const rows = [];

      try {
        await client.query("BEGIN");

        for (const [index, day] of days.entries()) {
          const paisa = index === days.length - 1 ? totalPaisa - perDay * (days.length - 1) : perDay;

          const result = await client.query(
            `
            INSERT INTO public.expenses
              (expense_date, category, amount, product_id, platform, note, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id
            `,
            [day, e.category, paisa / 100, e.productId, e.platform, note, req.admin?.email || null]
          );

          rows.push(result.rows[0]);
        }

        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }

      return res.status(201).json({
        success: true,
        days: days.length,
        message:
          days.length > 1
            ? `Saved ৳${e.amount} across ${days.length} days (৳${(perDay / 100).toFixed(2)} per day).`
            : "Saved.",
      });
    } catch (error) {
      return respond(res, error, "Unable to save expense.");
    }
  });

  app.put("/api/admin/expenses/:id", requireAdmin, async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid expense." });
    }

    try {
      const e = cleanExpense({ ...req.body, end_date: null });

      const result = await pool.query(
        `
        UPDATE public.expenses
        SET expense_date = $1, category = $2, amount = $3,
            product_id = $4, platform = $5, note = $6
        WHERE id = $7
        RETURNING *
        `,
        [e.expenseDate, e.category, e.amount, e.productId, e.platform, e.note, req.params.id]
      );

      if (!result.rows[0]) throw fail("Expense not found.", 404);

      return res.json({ success: true, expense: result.rows[0] });
    } catch (error) {
      return respond(res, error, "Unable to save expense.");
    }
  });

  app.delete("/api/admin/expenses/:id", requireAdmin, async (req, res) => {
    if (!UUID_REGEX.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid expense." });
    }

    try {
      const result = await pool.query(
        "DELETE FROM public.expenses WHERE id = $1 RETURNING id",
        [req.params.id]
      );

      if (!result.rows[0]) throw fail("Expense not found.", 404);

      return res.json({ success: true });
    } catch (error) {
      return respond(res, error, "Unable to delete expense.");
    }
  });

  // =========================================================
  // PROFIT & LOSS REPORT
  // ?from=YYYY-MM-DD&to=YYYY-MM-DD&product_id=&basis=confirmed|delivered
  // =========================================================
  app.get("/api/admin/reports/profit", requireAdmin, async (req, res) => {
    try {
      const { from, to } = readRange(req.query);
      const basis = req.query.basis === "delivered" ? "delivered" : "confirmed";
      const productId = UUID_REGEX.test(req.query.product_id || "") ? req.query.product_id : null;

      // Sold items in range, with their share of delivery charge and discount
      const itemsResult = await pool.query(
        `
        SELECT
          o.id AS order_id,
          to_char((o.created_at AT TIME ZONE 'Asia/Dhaka')::date, 'YYYY-MM-DD') AS day,
          oi.product_id,
          COALESCE(p.name, oi.product_name) AS product_name,
          oi.quantity,
          oi.price * oi.quantity AS sales,
          COALESCE(oi.unit_cost, p.cost_price, 0) * oi.quantity AS cogs,
          COALESCE(oi.unit_cost, p.cost_price, 0) = 0 AS missing_cost,
          CASE WHEN o.subtotal > 0
            THEN (oi.price * oi.quantity) / o.subtotal
            ELSE 0 END AS share,
          o.delivery_charge,
          COALESCE(o.discount, 0) AS discount,
          o.total,
          o.district,
          o.delivery_method,
          o.courier_cost
        FROM public.order_items oi
        JOIN public.orders o ON o.id = oi.order_id
        LEFT JOIN public.products p ON p.id = oi.product_id
        WHERE o.status = ANY($1::text[])
          AND (o.created_at AT TIME ZONE 'Asia/Dhaka')::date BETWEEN $2 AND $3
          AND ($4::uuid IS NULL OR oi.product_id = $4::uuid)
        `,
        [SALE_STATUSES[basis], from, to, productId]
      );

      const expensesResult = await pool.query(
        `
        SELECT
          to_char(e.expense_date, 'YYYY-MM-DD') AS day,
          e.category,
          e.amount,
          e.product_id,
          p.name AS product_name
        FROM public.expenses e
        LEFT JOIN public.products p ON p.id = e.product_id
        WHERE e.expense_date BETWEEN $1 AND $2
          AND ($3::uuid IS NULL OR e.product_id = $3::uuid)
        `,
        [from, to, productId]
      );

      // Orders not counted (for information)
      const otherOrders = await pool.query(
        `
        SELECT o.status, COUNT(*)::int AS count, COALESCE(SUM(o.total), 0) AS value
        FROM public.orders o
        WHERE (o.created_at AT TIME ZONE 'Asia/Dhaka')::date BETWEEN $1 AND $2
          AND NOT (o.status = ANY($3::text[]))
          AND o.status <> 'returned'
          AND (
            $4::uuid IS NULL OR EXISTS (
              SELECT 1 FROM public.order_items oi
              WHERE oi.order_id = o.id AND oi.product_id = $4::uuid
            )
          )
        GROUP BY o.status
        `,
        [from, to, SALE_STATUSES[basis], productId]
      );

      // Returned orders: courier still charges you, customer may pay something
      const returnsResult = await pool.query(
        `
        SELECT
          o.id AS order_id,
          to_char((o.created_at AT TIME ZONE 'Asia/Dhaka')::date, 'YYYY-MM-DD') AS day,
          oi.product_id,
          COALESCE(p.name, oi.product_name) AS product_name,
          CASE WHEN o.subtotal > 0
            THEN (oi.price * oi.quantity) / o.subtotal
            ELSE 0 END AS share,
          o.district,
          o.delivery_method,
          o.courier_cost,
          COALESCE(o.return_collected, 0) AS return_collected
        FROM public.order_items oi
        JOIN public.orders o ON o.id = oi.order_id
        LEFT JOIN public.products p ON p.id = oi.product_id
        WHERE o.status = 'returned'
          AND (o.created_at AT TIME ZONE 'Asia/Dhaka')::date BETWEEN $1 AND $2
          AND ($3::uuid IS NULL OR oi.product_id = $3::uuid)
        `,
        [from, to, productId]
      );

      const rates = await getCourierCosts(pool);

      const blank = () => ({
        orders: new Set(),
        units: 0,
        sales: 0,
        deliveryIncome: 0,
        discount: 0,
        cogs: 0,
        courierCost: 0,
        returns: new Set(),
        returnCollected: 0,
        returnCourierCost: 0,
        adCost: 0,
        otherExpenses: 0,
      });

      const total = blank();
      const daily = new Map(eachDay(from, to).map((day) => [day, blank()]));
      const products = new Map();
      let missingCostUnits = 0;

      const productRow = (id, name) => {
        const key = id || "deleted";
        if (!products.has(key)) {
          products.set(key, { ...blank(), productId: id, name: name || "Deleted product" });
        }
        return products.get(key);
      };

      for (const row of itemsResult.rows) {
        const share = Number(row.share);
        const values = {
          units: Number(row.quantity),
          sales: Number(row.sales),
          deliveryIncome: Number(row.delivery_charge) * share,
          discount: Number(row.discount) * share,
          cogs: Number(row.cogs),
          // Courier delivery charge + COD fee on the collected amount
          courierCost:
            (courierCostFor(row, rates) +
              (Number(row.total) * Number(rates.codPercent)) / 100) *
            share,
        };

        if (row.missing_cost) missingCostUnits += values.units;

        for (const target of [total, daily.get(row.day), productRow(row.product_id, row.product_name)]) {
          if (!target) continue;
          target.orders.add(row.order_id);
          for (const [key, value] of Object.entries(values)) target[key] += value;
        }
      }

      for (const row of returnsResult.rows) {
        const share = Number(row.share);
        const collected = Number(row.return_collected);
        const values = {
          returnCollected: collected * share,
          returnCourierCost:
            (courierCostFor(row, rates) +
              Number(rates.returnCharge) +
              (collected * Number(rates.codPercent)) / 100) *
            share,
        };

        for (const target of [total, daily.get(row.day), productRow(row.product_id, row.product_name)]) {
          if (!target) continue;
          target.returns.add(row.order_id);
          for (const [key, value] of Object.entries(values)) target[key] += value;
        }
      }

      const expensesByCategory = {};

      for (const row of expensesResult.rows) {
        const amount = Number(row.amount);
        const isAd = row.category === "ads";
        const key = isAd ? "adCost" : "otherExpenses";

        expensesByCategory[row.category] = (expensesByCategory[row.category] || 0) + amount;

        total[key] += amount;
        const day = daily.get(row.day);
        if (day) day[key] += amount;

        if (isAd && row.product_id) {
          productRow(row.product_id, row.product_name).adCost += amount;
        }
      }

      const finish = (row) => {
        const revenue = row.sales + row.deliveryIncome - row.discount + row.returnCollected;
        const grossProfit = revenue - row.cogs;
        const netProfit =
          grossProfit - row.courierCost - row.returnCourierCost - row.adCost - row.otherExpenses;

        return {
          orders: row.orders.size,
          units: row.units,
          sales: round(row.sales),
          deliveryIncome: round(row.deliveryIncome),
          discount: round(row.discount),
          revenue: round(revenue),
          cogs: round(row.cogs),
          grossProfit: round(grossProfit),
          courierCost: round(row.courierCost),
          returns: row.returns.size,
          returnCollected: round(row.returnCollected),
          returnCourierCost: round(row.returnCourierCost),
          returnLoss: round(row.returnCourierCost - row.returnCollected),
          adCost: round(row.adCost),
          otherExpenses: round(row.otherExpenses),
          netProfit: round(netProfit),
          margin: revenue > 0 ? round((netProfit / revenue) * 100) : 0,
          roas: row.adCost > 0 ? round(revenue / row.adCost) : null,
          costPerOrder: row.adCost > 0 && row.orders.size > 0 ? round(row.adCost / row.orders.size) : null,
        };
      };

      return res.json({
        success: true,
        from,
        to,
        basis,
        productId,
        summary: finish(total),
        daily: [...daily.entries()].map(([day, row]) => ({ day, ...finish(row) })),
        products: [...products.values()]
          .map((row) => ({ productId: row.productId, name: row.name, ...finish(row) }))
          .sort((a, b) => b.revenue - a.revenue),
        expensesByCategory: Object.fromEntries(
          Object.entries(expensesByCategory).map(([key, value]) => [key, round(value)])
        ),
        notCounted: otherOrders.rows.map((row) => ({
          status: row.status,
          count: row.count,
          value: round(row.value),
        })),
        missingCostUnits,
        courierRates: rates,
      });
    } catch (error) {
      return respond(res, error, "Unable to build profit report.");
    }
  });
}
