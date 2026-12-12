import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";

import SearchableLocation from "../components/SearchableLocation";
import { districtOptions, getUpazilaOptions } from "../data/locationHelpers";
import { formatMoney } from "../context/AdminDataContext";
import { adminRequest } from "../lib/adminApi";
import { CustomerBadge } from "./Customers";
import { Notice, inputClass, primaryButton } from "./ui";

export const sourceOptions = [
  { value: "facebook", label: "Facebook message" },
  { value: "instagram", label: "Instagram" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "phone", label: "Phone call" },
  { value: "website", label: "Website" },
  { value: "other", label: "Other" },
];

const isDhaka = (district) => ["dhaka", "ঢাকা"].includes(String(district).trim().toLowerCase());
const newRow = () => ({ key: crypto.randomUUID(), product_id: "", quantity: 1 });

// CREATE AN ORDER FROM FACEBOOK / PHONE
export default function NewOrder() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({
    customerName: "",
    phone: "",
    district: "",
    upazila: "",
    address: "",
    source: "facebook",
    discount: "",
    deliveryCharge: "",
    adminNote: "",
    confirmNow: true,
  });
  const [rows, setRows] = useState([newRow()]);
  const [previous, setPrevious] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest("/api/admin/inventory")
      .then((data) => setProducts((data.products || []).filter((p) => p.is_active)))
      .catch((err) => setError(err.message));
  }, []);

  // Existing customer? show their history and fill the address
  useEffect(() => {
    setPrevious(null);
    if (!/^01[3-9][0-9]{8}$/.test(form.phone)) return;

    adminRequest(`/api/admin/customers/${form.phone}`)
      .then((data) => {
        setPrevious(data.customer);
        setForm((current) => ({
          ...current,
          customerName: current.customerName || data.customer.name || "",
          district: current.district || data.customer.district || "",
          upazila: current.upazila || data.customer.upazila || "",
          address: current.address || data.customer.address || "",
        }));
      })
      .catch(() => {});
  }, [form.phone]);

  const set = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const subtotal = rows.reduce(
    (sum, row) => sum + Number(productMap.get(row.product_id)?.price || 0) * Number(row.quantity || 0),
    0
  );
  const autoDelivery = form.district ? (isDhaka(form.district) ? 70 : 130) : 0;
  const delivery = form.deliveryCharge === "" ? autoDelivery : Number(form.deliveryCharge);
  const total = subtotal + delivery - Number(form.discount || 0);

  const save = async (event) => {
    event.preventDefault();
    setError("");

    const items = rows
      .filter((row) => row.product_id)
      .map((row) => ({ product_id: row.product_id, quantity: Number(row.quantity) }));

    if (!items.length) {
      setError("Add at least one product.");
      return;
    }

    setSaving(true);

    try {
      const data = await adminRequest("/api/admin/orders", {
        method: "POST",
        body: JSON.stringify({ ...form, items }),
      });
      navigate(`/admin/orders/${data.orderId}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const used = new Set(rows.map((row) => row.product_id));

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-4xl">
        <Link to="/admin/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-brand">
          <ArrowLeft size={17} />
          Back to Orders
        </Link>

        <h1 className="mt-4 text-3xl font-extrabold">New Order</h1>
        <p className="mt-2 text-sm text-muted">
          For orders from Facebook / Instagram messages or phone calls.
        </p>

        <Notice error={error} />

        <form onSubmit={save} className="mt-6 space-y-6">
          {/* CUSTOMER */}
          <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <h2 className="text-lg font-extrabold">Customer</h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-secondary">
                Phone *
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={11}
                  placeholder="01XXXXXXXXX"
                  value={form.phone}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value.replace(/\D/g, "") }))
                  }
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-semibold text-secondary">
                Name *
                <input required value={form.customerName} onChange={set("customerName")} className={inputClass} />
              </label>
            </div>

            {previous && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-background p-3 text-xs text-secondary">
                <CustomerBadge badge={previous.badge} />
                <span>
                  Old customer: {previous.order_count} order(s), {previous.delivered_count} delivered,{" "}
                  <strong>{previous.returned_count} returned</strong>
                </span>
                {previous.note && <span className="font-semibold">Note: {previous.note}</span>}
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <SearchableLocation
                label="District / জেলা"
                placeholder="Search district"
                options={districtOptions}
                value={form.district}
                onChange={(value) => setForm((current) => ({ ...current, district: value, upazila: "" }))}
                required
              />
              <SearchableLocation
                label="Thana / Upazila"
                placeholder="Search or type thana"
                options={getUpazilaOptions(form.district)}
                value={form.upazila}
                onChange={(value) => setForm((current) => ({ ...current, upazila: value }))}
                disabled={!form.district}
                required
              />
            </div>

            <label className="mt-4 block text-sm font-semibold text-secondary">
              Full address *
              <textarea required rows={2} value={form.address} onChange={set("address")} className={inputClass} />
            </label>

            <label className="mt-4 block text-sm font-semibold text-secondary">
              Order came from
              <select value={form.source} onChange={set("source")} className={inputClass}>
                {sourceOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </section>

          {/* PRODUCTS */}
          <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <h2 className="text-lg font-extrabold">Products</h2>

            <div className="mt-4 space-y-2">
              {rows.map((row) => {
                const product = productMap.get(row.product_id);
                return (
                  <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-xl border border-line p-3 text-sm sm:grid-cols-[minmax(0,1fr)_4.5rem_6rem_auto] sm:border-0 sm:p-0">
                    <select
                      required
                      aria-label="Product"
                      value={row.product_id}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((r) => (r.key === row.key ? { ...r, product_id: event.target.value } : r))
                        )
                      }
                      className="col-span-full min-w-0 rounded-xl border border-field bg-surface p-2.5 sm:col-span-1"
                    >
                      <option value="">Select product</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id} disabled={used.has(p.id) && p.id !== row.product_id}>
                          {p.name} — ৳{Number(p.price)} (stock {p.stock})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      aria-label="Quantity"
                      value={row.quantity}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((r) => (r.key === row.key ? { ...r, quantity: event.target.value } : r))
                        )
                      }
                      className="rounded-xl border border-line p-2.5 outline-none focus:border-indigo-500"
                    />
                    <p className="text-right font-semibold">
                      {product ? formatMoney(Number(product.price) * Number(row.quantity || 0)) : "—"}
                    </p>
                    <button
                      type="button"
                      aria-label="Remove product"
                      disabled={rows.length === 1}
                      onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                      className="rounded-lg p-2 text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setRows((current) => [...current, newRow()])}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-brand"
            >
              <Plus size={14} />
              Add another product
            </button>
          </section>

          {/* TOTAL */}
          <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-secondary">
                Delivery charge (৳)
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder={form.district ? `Auto ৳${autoDelivery}` : "Select district first"}
                  value={form.deliveryCharge}
                  onChange={set("deliveryCharge")}
                  className={inputClass}
                />
              </label>
              <label className="block text-sm font-semibold text-secondary">
                Discount (৳)
                <input type="number" min="0" step="1" value={form.discount} onChange={set("discount")} className={inputClass} />
              </label>
            </div>

            <label className="mt-4 block text-sm font-semibold text-secondary">
              Admin note
              <input value={form.adminNote} onChange={set("adminNote")} className={inputClass} />
            </label>

            <div className="mt-5 space-y-1 rounded-xl bg-background p-4 text-sm">
              <p className="flex justify-between">
                <span className="text-muted">Products</span>
                {formatMoney(subtotal)}
              </p>
              <p className="flex justify-between">
                <span className="text-muted">Delivery</span>
                {formatMoney(delivery)}
              </p>
              {Number(form.discount) > 0 && (
                <p className="flex justify-between text-success">
                  <span>Discount</span>−{formatMoney(form.discount)}
                </p>
              )}
              <p className="flex justify-between border-t border-line pt-2 text-base font-extrabold">
                <span>Total (COD)</span>
                <span className="text-brand">{formatMoney(total)}</span>
              </p>
            </div>

            <label className="mt-5 flex items-start gap-2 text-sm font-semibold text-secondary">
              <input type="checkbox" checked={form.confirmNow} onChange={set("confirmNow")} className="mt-1" />
              <span>
                Confirm now (customer already confirmed in the message — stock is deducted now)
              </span>
            </label>

            <button type="submit" disabled={saving || total < 0} className={`${primaryButton} mt-5 w-full`}>
              {saving ? "Creating..." : "Create Order"}
            </button>
          </section>
        </form>
      </div>
    </main>
  );
}
