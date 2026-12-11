import { useCallback, useEffect, useMemo, useState } from "react";
import { Megaphone, Pencil, Plus, Receipt, Trash2 } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest, formatDate } from "../lib/adminApi";
import { addDays, isoDay, presetRange } from "../lib/dates";
import DateRangePicker from "./DateRangePicker";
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

export const expenseCategories = [
  { value: "ads", label: "Ad cost (Facebook / Google)" },
  { value: "delivery", label: "Other delivery cost (not per order)" },
  { value: "packaging", label: "Packaging" },
  { value: "salary", label: "Salary" },
  { value: "rent", label: "Rent" },
  { value: "utilities", label: "Internet / utilities" },
  { value: "other", label: "Other" },
];

const categoryLabel = Object.fromEntries(expenseCategories.map((c) => [c.value, c.label]));
const platforms = ["Facebook", "Instagram", "Google", "TikTok", "YouTube", "Other"];

// ADD / EDIT EXPENSE
function ExpenseForm({ expense, defaultCategory, products, lastAds, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    expense
      ? {
          expense_date: String(expense.expense_date).slice(0, 10),
          category: expense.category,
          amount: Number(expense.amount),
          product_id: expense.product_id || "",
          platform: expense.platform || "Facebook",
          note: expense.note || "",
        }
      : {
          expense_date: isoDay(),
          category: defaultCategory,
          amount: "",
          product_id: "",
          platform: "Facebook",
          note: "",
        }
  );
  const [multiDay, setMultiDay] = useState(false);
  const [endDate, setEndDate] = useState(isoDay());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  const isAd = form.category === "ads";

  // When was ad cost last entered for this product?
  const lastForProduct = lastAds?.byProduct?.find(
    (row) => (row.product_id || "") === (form.product_id || "")
  );

  const dayCount =
    multiDay && endDate >= form.expense_date
      ? Math.round((new Date(endDate) - new Date(form.expense_date)) / 86400000) + 1
      : 1;

  const fillMissingDays = () => {
    if (!lastForProduct) return;
    const start = addDays(lastForProduct.last_date, 1);
    setMultiDay(true);
    setForm((previous) => ({ ...previous, expense_date: start > isoDay() ? isoDay() : start }));
    setEndDate(isoDay());
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await adminRequest(expense ? `/api/admin/expenses/${expense.id}` : "/api/admin/expenses", {
        method: expense ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
          product_id: form.product_id || null,
          end_date: !expense && multiDay ? endDate : null,
        }),
      });
      onSaved(
        expense
          ? "Expense updated."
          : dayCount > 1
            ? `Saved across ${dayCount} days.`
            : isAd
              ? "Ad cost added."
              : "Expense added."
      );
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={expense ? "Edit expense" : isAd ? "Add ad cost" : "Add expense"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm">
        {!expense && (
          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <input type="checkbox" checked={multiDay} onChange={(event) => setMultiDay(event.target.checked)} />
            Several days at once (total is split equally per day)
          </label>
        )}

        <div className={`grid gap-4 ${multiDay && !expense ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <label className="block font-semibold text-slate-700">
            {multiDay && !expense ? "From" : "Date"}
            <input
              type="date"
              required
              max={isoDay()}
              value={form.expense_date}
              onChange={set("expense_date")}
              className={inputClass}
            />
          </label>
          {multiDay && !expense && (
            <label className="block font-semibold text-slate-700">
              To
              <input
                type="date"
                required
                min={form.expense_date}
                max={isoDay()}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className={inputClass}
              />
            </label>
          )}
          <label className="block font-semibold text-slate-700">
            {dayCount > 1 ? `Total amount (৳) for ${dayCount} days` : "Amount (৳)"}
            <input
              type="number"
              min="1"
              step="0.01"
              required
              value={form.amount}
              onChange={set("amount")}
              className={inputClass}
            />
          </label>
        </div>

        <label className="block font-semibold text-slate-700">
          Category
          <select value={form.category} onChange={set("category")} className={inputClass}>
            {expenseCategories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        {isAd && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              Product (which product was advertised)
              <select value={form.product_id} onChange={set("product_id")} className={inputClass}>
                <option value="">General / whole page</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-semibold text-slate-700">
              Platform
              <select value={form.platform} onChange={set("platform")} className={inputClass}>
                {platforms.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        {isAd && !expense && (
          <div className="rounded-xl bg-indigo-50 p-3 text-xs text-indigo-800">
            {lastForProduct ? (
              <>
                Last ad cost for <strong>{lastForProduct.product_name}</strong>:{" "}
                <strong>{formatDate(lastForProduct.last_date)}</strong>
                {lastForProduct.last_date < addDays(isoDay(), -1) && (
                  <button type="button" onClick={fillMissingDays} className="ml-2 font-bold underline">
                    Fill missing days
                  </button>
                )}
              </>
            ) : (
              "No ad cost entered yet for this product."
            )}
            {dayCount > 1 && Number(form.amount) > 0 && (
              <p className="mt-1">
                ≈ {formatMoney(Number(form.amount) / dayCount)} per day for {dayCount} days
              </p>
            )}
          </div>
        )}

        <label className="block font-semibold text-slate-700">
          Note
          <input value={form.note} maxLength={500} onChange={set("note")} className={inputClass} />
        </label>

        {error && <p className="font-semibold text-red-600">{error}</p>}

        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
          {saving ? "Saving..." : "Save"}
        </button>
      </form>
    </Modal>
  );
}

export default function Expenses() {
  const [range, setRange] = useState(() => ({ preset: "this_month", ...presetRange("this_month") }));
  const [category, setCategory] = useState("all");
  const [expenses, setExpenses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(null);
  const [lastAds, setLastAds] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ from: range.from, to: range.to });
      if (category !== "all") params.set("category", category);

      const [expenseData, inventoryData, lastData] = await Promise.all([
        adminRequest(`/api/admin/expenses?${params}`),
        adminRequest("/api/admin/inventory"),
        adminRequest("/api/admin/expenses/last"),
      ]);
      setExpenses(expenseData.expenses || []);
      setProducts(inventoryData.products || []);
      setLastAds(lastData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, category]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    let ads = 0;
    let other = 0;
    for (const e of expenses) {
      if (e.category === "ads") ads += Number(e.amount);
      else other += Number(e.amount);
    }
    return { ads, other, all: ads + other };
  }, [expenses]);

  const remove = async (expense) => {
    if (!window.confirm(`Delete this ${formatMoney(expense.amount)} expense?`)) return;

    try {
      await adminRequest(`/api/admin/expenses/${expense.id}`, { method: "DELETE" });
      setSuccess("Expense deleted.");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Financial Management"
          title="Expenses & Ad Costs"
          description="Add daily ad spend and business costs. They are used in the Profit & Loss report."
        >
          <button type="button" onClick={() => setEditing({ category: "ads" })} className={primaryButton}>
            <Megaphone size={17} />
            Add Ad Cost
          </button>
          <button type="button" onClick={() => setEditing({ category: "other" })} className={secondaryButton}>
            <Plus size={17} />
            Add Expense
          </button>
        </PageHeader>

        <Notice error={error} success={success} />

        {lastAds && (
          <p className="mt-4 text-sm text-slate-600">
            Last ad cost entered:{" "}
            <strong className={lastAds.lastDate && lastAds.lastDate < addDays(isoDay(), -1) ? "text-amber-700" : ""}>
              {lastAds.lastDate ? formatDate(lastAds.lastDate) : "never"}
            </strong>
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <DateRangePicker value={range} onChange={setRange} />
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none"
          >
            <option value="all">All categories</option>
            {expenseCategories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard label="Ad cost" value={formatMoney(totals.ads)} tone="blue" />
          <StatCard label="Other expenses" value={formatMoney(totals.other)} />
          <StatCard label="Total" value={formatMoney(totals.all)} tone="red" />
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <Loading text="Loading expenses..." />
          ) : expenses.length === 0 ? (
            <Empty icon={Receipt} title="No expenses in this period" text="Add your daily ad cost to see real profit." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Date</th>
                    <th className="p-4">Category</th>
                    <th className="p-4">Product / platform</th>
                    <th className="p-4">Note</th>
                    <th className="p-4 text-right">Amount</th>
                    <th className="p-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((expense) => (
                    <tr key={expense.id} className="hover:bg-slate-50/70">
                      <td className="p-4">{formatDate(expense.expense_date)}</td>
                      <td className="p-4 font-semibold">{categoryLabel[expense.category] || expense.category}</td>
                      <td className="p-4 text-slate-600">
                        {expense.category === "ads"
                          ? [expense.product_name || "General", expense.platform].filter(Boolean).join(" · ")
                          : "—"}
                      </td>
                      <td className="p-4 text-slate-600">{expense.note || "—"}</td>
                      <td className="p-4 text-right font-bold">{formatMoney(expense.amount)}</td>
                      <td className="p-4">
                        <div className="flex justify-end gap-3">
                          <button
                            type="button"
                            aria-label="Edit"
                            onClick={() => setEditing(expense)}
                            className="text-slate-500 hover:text-indigo-600"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete"
                            onClick={() => remove(expense)}
                            className="text-slate-500 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-4 text-xs text-slate-500">
          Do not add stock purchases or per-order courier charges here. Product cost comes from the cost price, and
          courier charges are calculated per order (Settings → Courier charges).
        </p>
      </div>

      {editing && (
        <ExpenseForm
          expense={editing.id ? editing : null}
          defaultCategory={editing.category}
          products={products}
          lastAds={lastAds}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setSuccess(message);
            load();
          }}
        />
      )}
    </main>
  );
}
