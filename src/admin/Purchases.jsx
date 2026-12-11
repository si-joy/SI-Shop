import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Plus, RefreshCw, Trash2, Truck } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest, formatDate } from "../lib/adminApi";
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

const today = () => new Date().toISOString().slice(0, 10);
const emptyRow = () => ({ key: crypto.randomUUID(), product_id: "", quantity: 1, unit_cost: "" });

// NEW PURCHASE FORM
function NewPurchase({ products, suppliers, onClose, onSaved }) {
  const [supplierId, setSupplierId] = useState("");
  const [date, setDate] = useState(today());
  const [invoiceNo, setInvoiceNo] = useState("");
  const [otherCost, setOtherCost] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState([emptyRow()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const itemsCost = rows.reduce((sum, row) => sum + Number(row.quantity || 0) * Number(row.unit_cost || 0), 0);
  const total = itemsCost + Number(otherCost || 0);

  const updateRow = (key, field, value) => {
    setRows((previous) =>
      previous.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, [field]: value };

        // Pre-fill the last known cost when a product is picked
        if (field === "product_id" && !row.unit_cost) {
          const cost = Number(productMap.get(value)?.cost_price || 0);
          if (cost > 0) next.unit_cost = cost;
        }

        return next;
      })
    );
  };

  const save = async (event) => {
    event.preventDefault();
    setError("");

    const items = rows.filter((row) => row.product_id);

    if (items.length === 0) {
      setError("Add at least one product.");
      return;
    }

    setSaving(true);

    try {
      const data = await adminRequest("/api/admin/purchases", {
        method: "POST",
        body: JSON.stringify({
          supplier_id: supplierId || null,
          purchase_date: date,
          invoice_no: invoiceNo,
          other_cost: Number(otherCost || 0),
          note,
          items: items.map((row) => ({
            product_id: row.product_id,
            quantity: Number(row.quantity),
            unit_cost: Number(row.unit_cost || 0),
          })),
        }),
      });
      onSaved(data.message);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const usedIds = new Set(rows.map((row) => row.product_id));

  return (
    <Modal title="New Purchase (Stock In)" onClose={onClose} wide>
      <form onSubmit={save} className="space-y-5 text-sm">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block font-semibold text-slate-700">
            Supplier
            <select value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className={inputClass}>
              <option value="">— No supplier —</option>
              {suppliers
                .filter((s) => s.is_active)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="block font-semibold text-slate-700">
            Purchase date
            <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
          </label>
          <label className="block font-semibold text-slate-700">
            Memo / invoice no.
            <input value={invoiceNo} maxLength={100} onChange={(event) => setInvoiceNo(event.target.value)} className={inputClass} />
          </label>
        </div>

        {suppliers.length === 0 && (
          <p className="text-xs text-slate-500">
            No suppliers yet.{" "}
            <Link to="/admin/suppliers" className="font-bold text-indigo-600">
              Add a supplier
            </Link>{" "}
            (optional).
          </p>
        )}

        <div>
          <p className="font-semibold text-slate-700">Products</p>
          <div className="mt-2 space-y-2">
            {rows.map((row) => (
              <div key={row.key} className="grid grid-cols-[1fr_80px_110px_36px] items-center gap-2">
                <select
                  required
                  value={row.product_id}
                  onChange={(event) => updateRow(row.key, "product_id", event.target.value)}
                  className="rounded-xl border border-slate-200 p-2.5 outline-none focus:border-indigo-500"
                >
                  <option value="">Select product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id} disabled={usedIds.has(p.id) && p.id !== row.product_id}>
                      {p.name} (stock {p.stock})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  aria-label="Quantity"
                  placeholder="Qty"
                  value={row.quantity}
                  onChange={(event) => updateRow(row.key, "quantity", event.target.value)}
                  className="rounded-xl border border-slate-200 p-2.5 outline-none focus:border-indigo-500"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  aria-label="Unit cost"
                  placeholder="Unit cost ৳"
                  value={row.unit_cost}
                  onChange={(event) => updateRow(row.key, "unit_cost", event.target.value)}
                  className="rounded-xl border border-slate-200 p-2.5 outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  aria-label="Remove row"
                  disabled={rows.length === 1}
                  onClick={() => setRows((previous) => previous.filter((r) => r.key !== row.key))}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRows((previous) => [...previous, emptyRow()])}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600"
          >
            <Plus size={14} />
            Add another product
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block font-semibold text-slate-700">
            Other cost (transport, packaging) ৳
            <input
              type="number"
              min="0"
              step="0.01"
              value={otherCost}
              onChange={(event) => setOtherCost(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block font-semibold text-slate-700">
            Note
            <input value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <div className="flex justify-between text-slate-600">
            <span>Products cost</span>
            <strong>{formatMoney(itemsCost)}</strong>
          </div>
          <div className="mt-1 flex justify-between text-slate-600">
            <span>Other cost</span>
            <strong>{formatMoney(otherCost)}</strong>
          </div>
          <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base">
            <span className="font-extrabold">Total purchase</span>
            <strong className="text-indigo-600">{formatMoney(total)}</strong>
          </div>
        </div>

        {error && <p className="font-semibold text-red-600">{error}</p>}

        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
          {saving ? "Saving..." : "Save Purchase & Add Stock"}
        </button>
      </form>
    </Modal>
  );
}

// PURCHASE DETAILS POPUP
function PurchaseDetails({ id, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest(`/api/admin/purchases/${id}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id]);

  const purchase = data?.purchase;

  return (
    <Modal title="Purchase details" onClose={onClose} wide>
      {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
      {!data && !error && <Loading />}
      {purchase && (
        <div className="text-sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <p>
              <span className="block text-slate-500">Supplier</span>
              <strong>{purchase.supplier_display_name || "—"}</strong>
            </p>
            <p>
              <span className="block text-slate-500">Date</span>
              <strong>{formatDate(purchase.purchase_date)}</strong>
            </p>
            <p>
              <span className="block text-slate-500">Memo / invoice</span>
              <strong>{purchase.invoice_no || "—"}</strong>
            </p>
          </div>
          <table className="mt-5 w-full text-left">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Product</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Unit cost</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 font-semibold">{item.product_name}</td>
                  <td className="py-3 text-right">{item.quantity}</td>
                  <td className="py-3 text-right">{formatMoney(item.unit_cost)}</td>
                  <td className="py-3 text-right">{formatMoney(item.quantity * item.unit_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ml-auto mt-4 max-w-xs space-y-1">
            <p className="flex justify-between">
              <span className="text-slate-500">Products</span>
              {formatMoney(purchase.items_cost)}
            </p>
            <p className="flex justify-between">
              <span className="text-slate-500">Other cost</span>
              {formatMoney(purchase.other_cost)}
            </p>
            <p className="flex justify-between border-t border-slate-200 pt-1 font-extrabold">
              <span>Total</span>
              {formatMoney(purchase.total_cost)}
            </p>
          </div>
          {purchase.note && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-slate-600">{purchase.note}</p>}
        </div>
      )}
    </Modal>
  );
}

export default function Purchases() {
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [purchaseData, inventoryData, supplierData] = await Promise.all([
        adminRequest("/api/admin/purchases"),
        adminRequest("/api/admin/inventory"),
        adminRequest("/api/admin/suppliers"),
      ]);
      setPurchases(purchaseData.purchases || []);
      setProducts(inventoryData.products || []);
      setSuppliers(supplierData.suppliers || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const monthTotal = useMemo(() => {
    const month = new Date().toISOString().slice(0, 7);
    return purchases
      .filter((p) => String(p.purchase_date).slice(0, 7) === month)
      .reduce((sum, p) => sum + Number(p.total_cost), 0);
  }, [purchases]);

  const allTotal = purchases.reduce((sum, p) => sum + Number(p.total_cost), 0);

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Inventory Management"
          title="Purchases"
          description="Record stock you buy. Saving a purchase adds stock and updates the product cost price."
        >
          <button type="button" onClick={() => setCreating(true)} disabled={loading} className={primaryButton}>
            <Plus size={17} />
            New Purchase
          </button>
          <button type="button" onClick={load} disabled={loading} className={secondaryButton}>
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          </button>
        </PageHeader>

        <Notice error={error} success={success} />

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard label="This month" value={formatMoney(monthTotal)} tone="blue" />
          <StatCard label="All purchases" value={formatMoney(allTotal)} />
          <StatCard label="Purchase entries" value={purchases.length} />
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <Loading text="Loading purchases..." />
          ) : purchases.length === 0 ? (
            <Empty icon={Truck} title="No purchases yet" text="Click “New Purchase” when you buy stock from a supplier." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Date</th>
                    <th className="p-4">Supplier</th>
                    <th className="p-4">Memo</th>
                    <th className="p-4 text-right">Products</th>
                    <th className="p-4 text-right">Units</th>
                    <th className="p-4 text-right">Total cost</th>
                    <th className="p-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchases.map((purchase) => (
                    <tr key={purchase.id} className="hover:bg-slate-50/70">
                      <td className="p-4">{formatDate(purchase.purchase_date)}</td>
                      <td className="p-4 font-semibold">{purchase.supplier_display_name || "—"}</td>
                      <td className="p-4 text-slate-600">{purchase.invoice_no || "—"}</td>
                      <td className="p-4 text-right">{purchase.item_count}</td>
                      <td className="p-4 text-right">{purchase.total_units}</td>
                      <td className="p-4 text-right font-bold">{formatMoney(purchase.total_cost)}</td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => setViewing(purchase.id)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline"
                        >
                          <Eye size={14} />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {creating && (
        <NewPurchase
          products={products}
          suppliers={suppliers}
          onClose={() => setCreating(false)}
          onSaved={(message) => {
            setCreating(false);
            setSuccess(message);
            load();
          }}
        />
      )}

      {viewing && <PurchaseDetails id={viewing} onClose={() => setViewing(null)} />}
    </main>
  );
}
