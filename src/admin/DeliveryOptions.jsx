// SELF DELIVERY + SEND A REFUSED PARCEL TO ANOTHER CUSTOMER
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bike,
  CheckCircle2,
  Forward,
  Loader2,
  PackageX,
  Truck,
} from "lucide-react";

import SearchableLocation from "../components/SearchableLocation";
import { districtOptions, getUpazilaOptions } from "../data/locationHelpers";
import { formatMoney } from "../context/AdminDataContext";
import { adminRequest } from "../lib/adminApi";
import { Modal, inputClass, primaryButton, secondaryButton } from "./ui";

const isDhaka = (district) => ["dhaka", "ঢাকা"].includes(String(district || "").trim().toLowerCase());

// ─────────────────────────────────────────────
// "Deliver it myself" choice (before Steadfast booking)
// ─────────────────────────────────────────────
export function ChooseSelfDelivery({ order, disabled, onChanged }) {
  const [open, setOpen] = useState(false);
  const [cost, setCost] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const finished = ["delivered", "cancelled", "returned"].includes(order.status);
  if (finished) return null;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await adminRequest(`/api/admin/orders/${order.id}/delivery-method`, {
        method: "PUT",
        body: JSON.stringify({ method: "self", cost }),
      });
      setOpen(false);
      setBusy(false);
      onChanged("Self delivery chosen. Steadfast booking is turned off for this order.");
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-slate-700 hover:text-indigo-600 disabled:opacity-50"
      >
        <Bike size={17} />
        Customer is nearby? Deliver it myself instead
      </button>

      {open && (
        <Modal title="Deliver this order yourself?" onClose={() => !busy && setOpen(false)}>
          <p className="text-sm leading-6 text-slate-600">
            The order won't go to Steadfast. You mark it “Out for delivery” and
            “Delivered” yourself; stock, payment and profit update the same way.
          </p>
          <label className="mt-4 block text-sm font-semibold text-slate-700">
            Your delivery cost (৳)
            <input
              type="number"
              min="0"
              step="1"
              inputMode="decimal"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
              placeholder="0"
              className={inputClass}
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              Rider, fuel or rickshaw fare. Leave empty if it cost nothing. Used only for profit.
            </span>
          </label>
          {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
          <div className="mt-5 flex gap-2">
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className={`${secondaryButton} flex-1`}>
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={save} className={`${primaryButton} flex-1`}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Bike size={16} />}
              Deliver myself
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

// ─────────────────────────────────────────────
// SELF DELIVERY CARD (replaces the Steadfast card)
// ─────────────────────────────────────────────
export function SelfDeliveryCard({ order, disabled, onChanged }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async (step, message) => {
    setBusy(step);
    setError("");
    try {
      await adminRequest(`/api/admin/orders/${order.id}/self-delivery`, {
        method: "POST",
        body: JSON.stringify({ step }),
      });
      setBusy("");
      onChanged(message);
    } catch (err) {
      setError(err.message);
      setBusy("");
    }
  };

  const backToCourier = async () => {
    setBusy("courier");
    setError("");
    try {
      await adminRequest(`/api/admin/orders/${order.id}/delivery-method`, {
        method: "PUT",
        body: JSON.stringify({ method: "courier" }),
      });
      setBusy("");
      onChanged("Switched back to Steadfast.");
    } catch (err) {
      setError(err.message);
      setBusy("");
    }
  };

  const { status } = order;
  const ready = ["confirmed", "processing"].includes(status);
  const out = status === "shipped";

  const steps = [
    { key: "confirmed", label: "Confirmed", done: ["confirmed", "processing", "shipped", "delivered"].includes(status) },
    { key: "shipped", label: "Out for delivery", done: ["shipped", "delivered"].includes(status) },
    { key: "delivered", label: "Delivered", done: status === "delivered" },
  ];

  return (
    <section className="mt-6 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
          <Bike size={22} />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Self delivery</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Delivered by you, not Steadfast · your cost{" "}
            {formatMoney(order.courierCost === "" ? 0 : Number(order.courierCost))}
          </p>
        </div>
      </div>

      {status === "returned" ? (
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          The customer did not take it. Stock is back.
        </p>
      ) : status === "cancelled" ? null : (
        <ol className="mt-4 grid grid-cols-3 gap-2">
          {steps.map((step) => (
            <li
              key={step.key}
              className={`rounded-xl px-2 py-2 text-center text-xs font-bold ${
                step.done ? "bg-emerald-50 text-emerald-700" : "bg-slate-50 text-slate-400"
              }`}
            >
              {step.done && <CheckCircle2 size={14} className="mx-auto mb-0.5" />}
              {step.label}
            </li>
          ))}
        </ol>
      )}

      {status === "pending" && (
        <p className="mt-4 text-sm text-slate-600">
          Confirm the order first (Order status → Confirmed). This takes the stock out.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {ready && (
          <button
            type="button"
            disabled={disabled || Boolean(busy)}
            onClick={() => run("out", "Marked out for delivery.")}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-4 py-2.5 text-sm font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
          >
            {busy === "out" ? <Loader2 size={16} className="animate-spin" /> : <Truck size={16} />}
            Out for delivery
          </button>
        )}
        {(ready || out) && (
          <button
            type="button"
            disabled={disabled || Boolean(busy)}
            onClick={() => run("delivered", "Delivered and cash received.")}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy === "delivered" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            Delivered · cash received {formatMoney(order.total)}
          </button>
        )}
        {out && (
          <button
            type="button"
            disabled={disabled || Boolean(busy)}
            onClick={() => run("failed", "Marked as not taken. Stock is back.")}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {busy === "failed" ? <Loader2 size={16} className="animate-spin" /> : <PackageX size={16} />}
            Customer didn't take it
          </button>
        )}
      </div>

      {ready && (
        <button
          type="button"
          disabled={disabled || Boolean(busy)}
          onClick={backToCourier}
          className="mt-3 text-xs font-bold text-indigo-600 hover:underline disabled:opacity-50"
        >
          Send with Steadfast instead
        </button>
      )}

      {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
    </section>
  );
}

// ─────────────────────────────────────────────
// SEND A REFUSED STEADFAST PARCEL TO ANOTHER CUSTOMER
// ─────────────────────────────────────────────
export function RedirectParcel({ order, courierRates, disabled }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", district: "", upazila: "", address: "", cod: "", courier_cost: "", failed_cost: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  // Orders the new customer already placed (website, phone ...)
  const [candidates, setCandidates] = useState([]);
  const [targetId, setTargetId] = useState("");
  const phoneReady = /^01[3-9]\d{8}$/.test(form.phone.trim());

  useEffect(() => {
    setTargetId("");
    if (!open || !phoneReady) {
      setCandidates([]);
      return;
    }
    let active = true;
    adminRequest(`/api/admin/orders/${order.id}/redirect-candidates?phone=${encodeURIComponent(form.phone.trim())}`)
      .then((data) => {
        if (!active) return;
        const list = data.orders || [];
        setCandidates(list);
        if (list.length === 1) setTargetId(list[0].id);
      })
      .catch(() => active && setCandidates([]));
    return () => {
      active = false;
    };
  }, [open, phoneReady, form.phone, order.id]);

  const useExisting = Boolean(targetId);

  const productTotal = order.subtotal;
  const newDelivery = form.district ? (isDhaka(form.district) ? 70 : 130) : null;
  const fullRate = (district) =>
    courierRates ? (isDhaka(district) ? courierRates.insideDhaka : courierRates.outsideDhaka) : null;
  const halfRate = form.district && fullRate(form.district) !== null ? Math.round(fullRate(form.district) / 2) : null;
  const firstRate = order.courierCost !== "" ? Number(order.courierCost) : fullRate(order.district);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await adminRequest(`/api/admin/orders/${order.id}/redirect`, {
        method: "POST",
        body: JSON.stringify(useExisting ? { target_order_id: targetId, courier_cost: form.courier_cost, failed_cost: form.failed_cost } : form),
      });
      navigate(`/admin/orders/${data.newOrderId}`);
      setOpen(false);
      setBusy(false);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="mt-4 flex w-full items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left hover:bg-amber-100 disabled:opacity-50"
      >
        <Forward size={18} className="mt-0.5 shrink-0 text-amber-700" />
        <span>
          <span className="block text-sm font-bold text-amber-900">Customer refused? Send this parcel to another customer</span>
          <span className="mt-0.5 block text-xs text-amber-800">
            Before it returns, Steadfast delivers it to a new address for half the charge.
          </span>
        </span>
      </button>

      {open && (
        <Modal title="Send parcel to another customer" onClose={() => !busy && setOpen(false)}>
          <form onSubmit={save} className="space-y-4 text-sm">
            <div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
              <p className="font-bold">What happens</p>
              <p>
                This order (#{order.id.slice(0, 8).toUpperCase()}, {order.customerName}) becomes <b>Returned</b>.
                The Steadfast parcel ({order.trackingCode || order.consignmentId}) moves to the new customer's order,
                so delivery updates arrive there. If the new customer already ordered, choose that order and no
                duplicate is made.
              </p>
              <p className="mt-1 font-bold">
                You still need to change the name, phone, address and COD of this parcel in the Steadfast portal.
              </p>
            </div>

            <label className="block font-semibold text-slate-700">
              New customer's phone *
              <input required type="tel" inputMode="numeric" pattern="01[3-9][0-9]{8}" value={form.phone} onChange={set("phone")} placeholder="01XXXXXXXXX" className={inputClass} />
            </label>

            {candidates.length > 0 && (
              <fieldset className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
                <legend className="px-1 text-xs font-bold text-indigo-900">This customer already ordered</legend>
                <div className="space-y-2">
                  {candidates.map((item) => (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border bg-white p-2.5 ${
                        targetId === item.id ? "border-indigo-600 ring-1 ring-indigo-600" : "border-slate-200"
                      }`}
                    >
                      <input
                        type="radio"
                        name="target"
                        checked={targetId === item.id}
                        onChange={() => setTargetId(item.id)}
                        className="mt-1 accent-indigo-600"
                      />
                      <span className="min-w-0 text-xs text-slate-700">
                        <b className="text-slate-900">
                          #{item.id.slice(0, 8).toUpperCase()} · {item.customer_name} · {formatMoney(item.total)}
                        </b>
                        <span className="block capitalize">{item.status} · {item.upazila}, {item.district}</span>
                        <span className="block truncate">
                          {(item.items || []).map((line) => `${line.name} × ${line.quantity}`).join(", ")}
                        </span>
                      </span>
                    </label>
                  ))}
                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border bg-white p-2.5 text-xs ${
                      !targetId ? "border-indigo-600 ring-1 ring-indigo-600" : "border-slate-200"
                    }`}
                  >
                    <input type="radio" name="target" checked={!targetId} onChange={() => setTargetId("")} className="accent-indigo-600" />
                    <b className="text-slate-900">Make a new order instead</b>
                  </label>
                </div>
                {useExisting && (
                  <p className="mt-2 text-xs text-indigo-900">
                    The parcel goes to this order, no new order is made. Its address and amount stay as they are.
                  </p>
                )}
              </fieldset>
            )}

            {!useExisting && (
              <>
                <label className="block font-semibold text-slate-700">
                  New customer name *
                  <input required minLength={2} value={form.name} onChange={set("name")} className={inputClass} />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <SearchableLocation
                    label="District"
                    placeholder="Search district"
                    options={districtOptions}
                    value={form.district}
                    onChange={(value) => setForm((current) => ({ ...current, district: value, upazila: "" }))}
                    required
                  />
                  <SearchableLocation
                    label="Thana / Upazila"
                    placeholder="Search thana"
                    options={getUpazilaOptions(form.district)}
                    value={form.upazila}
                    onChange={(value) => setForm((current) => ({ ...current, upazila: value }))}
                    disabled={!form.district}
                    required
                  />
                </div>

                <label className="block font-semibold text-slate-700">
                  Full address *
                  <textarea required minLength={5} rows={2} value={form.address} onChange={set("address")} className={inputClass} />
                </label>

                <label className="block font-semibold text-slate-700">
                  Amount to collect (COD) ৳
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.cod}
                    onChange={set("cod")}
                    placeholder={newDelivery !== null ? String(productTotal + newDelivery) : "Products + delivery"}
                    className={inputClass}
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-500">
                    Products {formatMoney(productTotal)}
                    {newDelivery !== null ? ` + delivery ${formatMoney(newDelivery)}` : ""}. Lower it if you give a discount.
                  </span>
                </label>
              </>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block font-semibold text-slate-700">
                Steadfast charge for the new delivery ৳
                <input type="number" min="0" step="1" value={form.courier_cost} onChange={set("courier_cost")} placeholder={halfRate !== null ? `Half rate ${halfRate}` : "Half rate"} className={inputClass} />
              </label>
              <label className="block font-semibold text-slate-700">
                Charge for the refused delivery ৳
                <input type="number" min="0" step="1" value={form.failed_cost} onChange={set("failed_cost")} placeholder={firstRate !== null ? `Full rate ${firstRate}` : "Full rate"} className={inputClass} />
              </label>
            </div>
            <p className="-mt-2 text-xs text-slate-500">Leave these empty to use the half and full rates from Settings. Used only for profit.</p>

            {error && <p role="alert" className="font-semibold text-red-600">{error}</p>}

            <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Forward size={16} />}
              {useExisting ? "Give parcel to this order" : "Create new order and move parcel"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
