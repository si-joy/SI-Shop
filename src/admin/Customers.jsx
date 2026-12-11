import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, MessageCircle, Phone, Search, UserRound } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest, formatDate } from "../lib/adminApi";
import CustomerAccountBox from "./CustomerAccountBox";
import { Empty, Loading, Modal, Notice, PageHeader, StatCard, inputClass, primaryButton, secondaryButton } from "./ui";

export const badgeStyles = {
  new: { label: "New", className: "bg-indigo-50 text-indigo-700" },
  repeat: { label: "Repeat", className: "bg-green-50 text-green-700" },
  vip: { label: "VIP", className: "bg-purple-50 text-purple-700" },
  risky: { label: "Risky", className: "bg-amber-50 text-amber-700" },
  blocked: { label: "Blocked", className: "bg-red-50 text-red-700" },
  normal: { label: "Customer", className: "bg-slate-100 text-slate-600" },
};

const tags = [
  { value: "normal", label: "Normal" },
  { value: "vip", label: "VIP (special customer)" },
  { value: "risky", label: "Risky (check before confirming)" },
  { value: "blocked", label: "Blocked (cannot place orders)" },
];

export function CustomerBadge({ badge }) {
  const style = badgeStyles[badge] || badgeStyles.normal;
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${style.className}`}>{style.label}</span>;
}

function downloadCsv(rows) {
  const header = ["Name", "Phone", "District", "Orders", "Delivered", "Returned", "Cancelled", "Total spent", "Last order", "Tag"];
  const escape = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = rows.map((c) =>
    [c.name, c.phone, c.district, c.order_count, c.delivered_count, c.returned_count, c.cancelled_count, c.total_spent, formatDate(c.last_order_at), c.tag]
      .map(escape)
      .join(",")
  );
  const url = URL.createObjectURL(new Blob(["﻿" + [header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "si-shop-customers.csv";
  link.click();
  URL.revokeObjectURL(url);
}

// CUSTOMER DETAILS POPUP
function CustomerDetails({ phone, onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [tag, setTag] = useState("normal");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest(`/api/admin/customers/${phone}`)
      .then((result) => {
        setData(result);
        setTag(result.customer.tag || "normal");
        setNote(result.customer.note || "");
      })
      .catch((err) => setError(err.message));
  }, [phone]);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await adminRequest(`/api/admin/customers/${phone}`, { method: "PUT", body: JSON.stringify({ tag, note }) });
      onSaved("Customer saved.");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const c = data?.customer;

  return (
    <Modal title={c ? c.name : "Customer"} onClose={onClose} wide>
      {error && <p className="mb-3 text-sm font-semibold text-red-600">{error}</p>}
      {!data && !error && <Loading />}
      {c && (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <CustomerBadge badge={c.badge} />
            <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 font-semibold text-indigo-600">
              <Phone size={14} />
              {c.phone}
            </a>
            <a href={`https://wa.me/88${c.phone}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-green-700">
              <MessageCircle size={14} />
              WhatsApp
            </a>
          </div>

          <p className="text-slate-600">
            {c.address}, {[c.upazila, c.district].filter(Boolean).join(", ")}
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Orders", c.order_count],
              ["Delivered", c.delivered_count],
              ["Returned (sent back)", c.returned_count],
              ["Cancelled (before sending)", c.cancelled_count],
              ["Total spent (delivered)", formatMoney(c.total_spent)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-lg font-extrabold">{value}</p>
              </div>
            ))}
          </div>

          <div>
            <p className="font-bold">Order history</p>
            <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.orders.map((order) => (
                <Link
                  key={order.id}
                  to={`/admin/orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-slate-50"
                >
                  <div>
                    <p className="font-semibold">{order.products || "—"}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(order.created_at)} · #{String(order.id).slice(0, 8)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{formatMoney(order.total)}</p>
                    <p className="text-xs capitalize text-slate-500">{order.status}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              Tag
              <select value={tag} onChange={(event) => setTag(event.target.value)} className={inputClass}>
                {tags.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-semibold text-slate-700">
              Note
              <input value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} className={inputClass} />
            </label>
          </div>

          {tag === "blocked" && (
            <p className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
              Blocked numbers cannot place new orders on the website.
            </p>
          )}

          <button type="button" onClick={save} disabled={saving} className={`${primaryButton} w-full`}>
            {saving ? "Saving..." : "Save Customer"}
          </button>

          <CustomerAccountBox phone={phone} />
        </div>
      )}
    </Modal>
  );
}

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [viewing, setViewing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await adminRequest("/api/admin/customers");
      setCustomers(data.customers || []);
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
    return customers.filter((c) => {
      const matches = [c.name, c.phone, c.district].join(" ").toLowerCase().includes(text);
      const byFilter =
        filter === "all" ||
        (filter === "repeat" && c.delivered_count >= 2) ||
        (filter === "risky" && ["risky", "blocked"].includes(c.badge)) ||
        (filter === "vip" && c.tag === "vip");
      return matches && byFilter;
    });
  }, [customers, query, filter]);

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">
        <PageHeader eyebrow="Customer Management" title="Customers" description="Everyone who ordered, grouped by phone number.">
          <button type="button" onClick={() => downloadCsv(visible)} disabled={!visible.length} className={secondaryButton}>
            <Download size={17} />
            Export CSV
          </button>
        </PageHeader>

        <Notice error={error} success={success} />

        {summary && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Customers" value={summary.total} />
            <StatCard label="Repeat (2+ delivered)" value={summary.repeat} tone="green" />
            <StatCard label="VIP" value={summary.vip} tone="blue" />
            <StatCard label="Risky / blocked" value={summary.risky} tone={summary.risky ? "amber" : "slate"} />
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label className="flex min-w-[220px] flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 sm:max-w-md">
            <Search size={18} className="text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, phone or district..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          {[
            ["all", "All"],
            ["repeat", "Repeat"],
            ["vip", "VIP"],
            ["risky", "Risky / blocked"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-lg px-4 py-2 text-xs font-bold ${filter === value ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-indigo-50"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <Loading text="Loading customers..." />
          ) : visible.length === 0 ? (
            <Empty icon={UserRound} title="No customers found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Phone</th>
                    <th className="p-4 text-right">Orders</th>
                    <th className="p-4 text-right">Delivered</th>
                    <th className="p-4 text-right">Returned</th>
                    <th className="p-4 text-right">Cancelled</th>
                    <th className="p-4 text-right">Total spent</th>
                    <th className="p-4">Last order</th>
                    <th className="p-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((c) => (
                    <tr key={c.phone} className="cursor-pointer hover:bg-slate-50/70" onClick={() => setViewing(c.phone)}>
                      <td className="p-4">
                        <p className="font-semibold text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">{c.district}</p>
                      </td>
                      <td className="p-4">{c.phone}</td>
                      <td className="p-4 text-right">{c.order_count}</td>
                      <td className="p-4 text-right">{c.delivered_count}</td>
                      <td className={`p-4 text-right ${c.returned_count ? "font-bold text-red-600" : ""}`}>
                        {c.returned_count}
                      </td>
                      <td className="p-4 text-right text-slate-500">{c.cancelled_count}</td>
                      <td className="p-4 text-right font-bold">{formatMoney(c.total_spent)}</td>
                      <td className="p-4">{formatDate(c.last_order_at)}</td>
                      <td className="p-4">
                        <CustomerBadge badge={c.badge} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-4 text-xs text-slate-500">
          "Risky" is shown automatically when a customer returned 2 or more parcels and at least half of the parcels sent
          to them came back. Cancelling before sending is not counted.
        </p>
      </div>

      {viewing && (
        <CustomerDetails
          phone={viewing}
          onClose={() => setViewing(null)}
          onSaved={(message) => {
            setViewing(null);
            setSuccess(message);
            load();
          }}
        />
      )}
    </main>
  );
}
