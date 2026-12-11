import { optimizeImage } from "../lib/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Boxes,
  History,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Truck,
} from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest, formatDateTime } from "../lib/adminApi";
import {
  Empty,
  Loading,
  Modal,
  Notice,
  PageHeader,
  StatCard,
  inputClass,
  primaryButton,
  secondaryButton,
} from "./ui";

const movementLabels = {
  opening: "Opening stock",
  purchase: "Purchase (stock in)",
  order_out: "Order confirmed (stock out)",
  order_return: "Order cancelled / returned (stock in)",
  adjustment: "Manual adjustment",
  manual_edit: "Edited in product form",
};

const reasons = [
  { value: "count_correction", label: "Stock count correction" },
  { value: "damaged", label: "Damaged" },
  { value: "lost", label: "Lost / missing" },
  { value: "gift_sample", label: "Gift / sample" },
  { value: "other", label: "Other" },
];

function stockState(product) {
  const stock = Number(product.stock);
  if (stock <= 0) return { label: "Out of stock", className: "bg-red-50 text-red-700" };
  if (stock <= Number(product.low_stock_threshold))
    return { label: "Low stock", className: "bg-amber-50 text-amber-700" };
  return { label: "In stock", className: "bg-green-50 text-green-700" };
}

// ADJUST STOCK POPUP
function AdjustStock({ product, onClose, onSaved }) {
  const [direction, setDirection] = useState("add");
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("count_correction");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const change = (direction === "add" ? 1 : -1) * Number(quantity || 0);
  const nextStock = Number(product.stock) + change;

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const data = await adminRequest("/api/admin/stock-adjustments", {
        method: "POST",
        body: JSON.stringify({ product_id: product.id, change, reason, note }),
      });
      onSaved(data.message);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={`Adjust stock · ${product.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-2">
          {[
            ["add", "Add stock (+)"],
            ["remove", "Remove stock (−)"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirection(value)}
              className={`rounded-xl border p-3 font-bold ${
                direction === value
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 text-slate-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="block font-semibold text-slate-700">
          Quantity
          <input
            type="number"
            min="1"
            step="1"
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="block font-semibold text-slate-700">
          Reason
          <select value={reason} onChange={(event) => setReason(event.target.value)} className={inputClass}>
            {reasons.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block font-semibold text-slate-700">
          Note (optional)
          <input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} className={inputClass} />
        </label>

        <p className="rounded-xl bg-slate-50 p-3 text-slate-600">
          Current stock <strong>{product.stock}</strong> → new stock{" "}
          <strong className={nextStock < 0 ? "text-red-600" : "text-slate-900"}>{nextStock}</strong>
        </p>

        {error && <p className="font-semibold text-red-600">{error}</p>}

        <button type="submit" disabled={saving || !quantity || nextStock < 0} className={`${primaryButton} w-full`}>
          {saving ? "Saving..." : "Save Adjustment"}
        </button>
      </form>
    </Modal>
  );
}

// STOCK HISTORY POPUP
function StockHistory({ product, onClose }) {
  const [movements, setMovements] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest(`/api/admin/stock-movements?product_id=${product.id}`)
      .then((data) => setMovements(data.movements))
      .catch((err) => setError(err.message));
  }, [product.id]);

  return (
    <Modal title={`Stock history · ${product.name}`} onClose={onClose} wide>
      {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
      {!movements && !error && <Loading text="Loading stock history..." />}
      {movements?.length === 0 && <p className="text-sm text-slate-500">No stock movements yet.</p>}
      {movements?.length > 0 && (
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Date</th>
                <th className="py-2">Type</th>
                <th className="py-2 text-right">Change</th>
                <th className="py-2 text-right">Stock after</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((movement) => (
                <tr key={movement.id}>
                  <td className="py-3 pr-3 text-xs text-slate-500">{formatDateTime(movement.created_at)}</td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold">{movementLabels[movement.movement_type] || movement.movement_type}</p>
                    {movement.note && <p className="text-xs text-slate-500">{movement.note}</p>}
                  </td>
                  <td
                    className={`py-3 text-right font-bold ${
                      movement.change > 0 ? "text-green-700" : "text-red-600"
                    }`}
                  >
                    {movement.change > 0 ? `+${movement.change}` : movement.change}
                  </td>
                  <td className="py-3 text-right font-semibold">{movement.stock_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

export default function Inventory() {
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [adjusting, setAdjusting] = useState(null);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await adminRequest("/api/admin/inventory");
      setProducts(data.products || []);
      setSummary(data.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();

    return products.filter((product) => {
      const stock = Number(product.stock);
      const low = stock <= Number(product.low_stock_threshold);
      const matchesFilter =
        filter === "all" || (filter === "low" && low && stock > 0) || (filter === "out" && stock <= 0);

      return matchesFilter && product.name.toLowerCase().includes(text);
    });
  }, [products, query, filter]);

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Inventory Management"
          title="Inventory"
          description="Stock levels, cost, low stock alerts and every stock in / out record."
        >
          <Link to="/admin/purchases" className={primaryButton}>
            <Truck size={17} />
            New Purchase
          </Link>
          <button type="button" onClick={load} disabled={loading} className={secondaryButton}>
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </PageHeader>

        <Notice error={error} success={success} />

        {summary && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Units in stock" value={summary.totalUnits.toLocaleString("en-BD")} />
            <StatCard
              label="Stock value (cost)"
              value={formatMoney(summary.stockCostValue)}
              hint={`Sale value ${formatMoney(summary.stockSaleValue)}`}
              tone="blue"
            />
            <StatCard label="Low stock" value={summary.lowStock} tone={summary.lowStock ? "amber" : "slate"} />
            <StatCard label="Out of stock" value={summary.outOfStock} tone={summary.outOfStock ? "red" : "slate"} />
          </div>
        )}

        {(summary?.lowStock > 0 || summary?.outOfStock > 0) && (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <AlertTriangle size={19} className="mt-0.5 shrink-0" />
            <p>
              <strong>{summary.lowStock + summary.outOfStock} product(s)</strong> need restocking. Add a purchase
              to increase stock.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="flex min-w-[220px] flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:max-w-md">
            <Search size={18} className="text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search product..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          {[
            ["all", "All"],
            ["low", "Low stock"],
            ["out", "Out of stock"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-lg px-4 py-2 text-xs font-bold ${
                filter === value ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-indigo-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <Loading text="Loading inventory..." />
          ) : visible.length === 0 ? (
            <Empty icon={Boxes} title="No products to show" text="Try another search or filter." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Product</th>
                    <th className="p-4 text-right">Stock</th>
                    <th className="p-4 text-right">Pending orders</th>
                    <th className="p-4 text-right">Alert at</th>
                    <th className="p-4 text-right">Cost price</th>
                    <th className="p-4 text-right">Sale price</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((product) => {
                    const state = stockState(product);
                    return (
                      <tr key={product.id} className="hover:bg-slate-50/70">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            {product.image_url ? (
                              <img src={optimizeImage(product.image_url, 100)} loading="lazy" alt="" className="h-10 w-10 rounded-lg object-cover" />
                            ) : (
                              <div className="h-10 w-10 rounded-lg bg-slate-100" />
                            )}
                            <div>
                              <p className="font-semibold text-slate-900">{product.name}</p>
                              {!product.is_active && <p className="text-xs text-slate-400">Hidden from store</p>}
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-right text-base font-extrabold">{product.stock}</td>
                        <td className="p-4 text-right text-slate-600">{product.reserved || "—"}</td>
                        <td className="p-4 text-right text-slate-600">{product.low_stock_threshold}</td>
                        <td className="p-4 text-right">
                          {Number(product.cost_price) > 0 ? (
                            formatMoney(product.cost_price)
                          ) : (
                            <span className="text-xs text-slate-400">Not set</span>
                          )}
                        </td>
                        <td className="p-4 text-right">{formatMoney(product.price)}</td>
                        <td className="p-4">
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${state.className}`}>
                            {state.label}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex gap-3 text-xs font-bold">
                            <button
                              type="button"
                              onClick={() => setAdjusting(product)}
                              className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                            >
                              <SlidersHorizontal size={14} />
                              Adjust
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewing(product)}
                              className="inline-flex items-center gap-1 text-slate-600 hover:underline"
                            >
                              <History size={14} />
                              History
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-4 text-xs text-slate-500">
          "Pending orders" are units in orders not yet confirmed. Stock is deducted only when you confirm an order.
          Cost price updates automatically (average) when you add a purchase.
        </p>
      </div>

      {adjusting && (
        <AdjustStock
          product={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={(message) => {
            setAdjusting(null);
            setSuccess(message);
            load();
          }}
        />
      )}

      {viewing && <StockHistory product={viewing} onClose={() => setViewing(null)} />}
    </main>
  );
}
