import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Download, Megaphone, RefreshCw } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest } from "../lib/adminApi";
import { presetRange } from "../lib/dates";
import DateRangePicker from "./DateRangePicker";
import { Loading, Notice, PageHeader, StatCard, primaryButton, secondaryButton } from "./ui";
import { expenseCategories } from "./Expenses";

const categoryLabel = Object.fromEntries(expenseCategories.map((c) => [c.value, c.label]));

const profitClass = (value) => (value < 0 ? "text-red-600" : "text-green-700");

function shortDay(day) {
  return new Date(`${day}T00:00:00`).toLocaleDateString("en-BD", { day: "2-digit", month: "short" });
}

function downloadCsv(report) {
  const header = ["Date", "Orders", "Units", "Revenue", "Product cost", "Courier", "Returns", "Return loss", "Ad cost", "Other expenses", "Net profit"];
  const rows = report.daily.map((d) => [d.day, d.orders, d.units, d.revenue, d.cogs, d.courierCost, d.returns, d.returnLoss, d.adCost, d.otherExpenses, d.netProfit]);
  const csv = [header, ...rows].map((row) => row.join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `si-shop-profit-${report.from}-to-${report.to}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// SIMPLE DAILY PROFIT BAR CHART
function DailyChart({ daily }) {
  const max = Math.max(1, ...daily.map((d) => Math.abs(d.netProfit)));

  return (
    <div className="flex h-44 items-center gap-1 overflow-x-auto pb-1">
      {daily.map((d) => {
        const height = Math.max(2, (Math.abs(d.netProfit) / max) * 80);
        const negative = d.netProfit < 0;
        return (
          <div
            key={d.day}
            title={`${shortDay(d.day)}: ${formatMoney(d.netProfit)}`}
            className="flex h-full min-w-[10px] flex-1 flex-col items-center justify-center"
          >
            <div className="flex h-1/2 w-full items-end">
              {!negative && <div className="w-full rounded-t bg-green-500" style={{ height: `${height}%` }} />}
            </div>
            <div className="flex h-1/2 w-full items-start border-t border-slate-200">
              {negative && <div className="w-full rounded-b bg-red-400" style={{ height: `${height}%` }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Reports() {
  const [range, setRange] = useState(() => ({ preset: "this_month", ...presetRange("this_month") }));
  const [productId, setProductId] = useState("");
  const [basis, setBasis] = useState("confirmed");
  const [products, setProducts] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest("/api/admin/inventory")
      .then((data) => setProducts(data.products || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ from: range.from, to: range.to, basis });
      if (productId) params.set("product_id", productId);
      setReport(await adminRequest(`/api/admin/reports/profit?${params}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, productId, basis]);

  useEffect(() => {
    load();
  }, [load]);

  const s = report?.summary;
  const activeDays = useMemo(
    () => (report?.daily || []).filter((d) => d.orders > 0 || d.returns > 0 || d.adCost > 0 || d.otherExpenses > 0),
    [report]
  );

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Financial Management"
          title="Profit & Loss"
          description="Sales, product cost, ad cost and expenses for any date range or product."
        >
          <Link to="/admin/expenses" className={primaryButton}>
            <Megaphone size={17} />
            Add Ad Cost
          </Link>
          <button type="button" onClick={() => report && downloadCsv(report)} disabled={!report} className={secondaryButton}>
            <Download size={17} />
            CSV
          </button>
          <button type="button" onClick={load} disabled={loading} className={secondaryButton}>
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          </button>
        </PageHeader>

        {/* FILTERS */}
        <div className="mt-6 grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex sm:flex-wrap sm:items-center sm:gap-3">
          <DateRangePicker value={range} onChange={setRange} />

          <select
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none sm:w-auto"
          >
            <option value="">All products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={basis}
            onChange={(event) => setBasis(event.target.value)}
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none sm:w-auto"
          >
            <option value="confirmed">Count confirmed orders</option>
            <option value="delivered">Count delivered orders only</option>
          </select>
        </div>

        <Notice error={error} />

        {loading && !report ? (
          <Loading text="Calculating profit..." />
        ) : (
          s && (
            <>
              {/* KEY NUMBERS */}
              <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatCard label="Revenue" value={formatMoney(s.revenue)} hint={`${s.orders} orders · ${s.units} units`} tone="blue" />
                <StatCard label="Product cost" value={formatMoney(s.cogs)} hint={`Gross profit ${formatMoney(s.grossProfit)}`} />
                <StatCard
                  label="Ad cost"
                  value={formatMoney(s.adCost)}
                  hint={
                    s.roas !== null
                      ? `ROAS ${s.roas}x · ${s.costPerOrder !== null ? `${formatMoney(s.costPerOrder)} per order` : "no orders"}`
                      : "No ad cost added"
                  }
                />
                <StatCard
                  label="Net profit"
                  value={formatMoney(s.netProfit)}
                  hint={`Margin ${s.margin}%`}
                  tone={s.netProfit < 0 ? "red" : "green"}
                />
              </div>

              {report.missingCostUnits > 0 ? (
                <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  <AlertTriangle size={19} className="mt-0.5 shrink-0" />
                  <p>
                    {report.missingCostUnits} sold unit(s) have no cost price, so profit looks higher than it is. Set
                    the cost price in{" "}
                    <Link to="/admin/inventory" className="font-bold underline">
                      Inventory
                    </Link>{" "}
                    or add a purchase.
                  </p>
                </div>
              ) : null}

              <div className="mt-6 grid gap-6 lg:grid-cols-3">
                {/* BREAKDOWN */}
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-extrabold">Calculation</h2>
                  <dl className="mt-4 space-y-2 text-sm">
                    {[
                      ["Product sales", s.sales],
                      ["+ Delivery charge collected", s.deliveryIncome],
                      ["− Discounts given", -s.discount],
                      ...(s.returnCollected > 0 ? [["+ Collected on returns", s.returnCollected]] : []),
                      ["= Revenue", s.revenue, true],
                      ["− Product cost", -s.cogs],
                      ["= Gross profit", s.grossProfit, true],
                      ["− Courier charge + COD fee", -s.courierCost],
                      ...(s.returns > 0 ? [[`− Courier cost on ${s.returns} return(s)`, -s.returnCourierCost]] : []),
                      ["− Ad cost", -s.adCost],
                      ["− Other expenses", -s.otherExpenses],
                    ].map(([label, value, bold]) => (
                      <div key={label} className={`flex justify-between ${bold ? "border-t border-slate-100 pt-2 font-bold" : ""}`}>
                        <dt className="text-slate-600">{label}</dt>
                        <dd>{formatMoney(value)}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between border-t-2 border-slate-200 pt-2 text-base font-extrabold">
                      <dt>Net profit</dt>
                      <dd className={profitClass(s.netProfit)}>{formatMoney(s.netProfit)}</dd>
                    </div>
                  </dl>

                  {s.returns > 0 && (
                    <p className={`mt-4 rounded-xl p-3 text-xs ${s.returnLoss > 0 ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
                      {s.returns} returned order(s): courier cost {formatMoney(s.returnCourierCost)}, collected{" "}
                      {formatMoney(s.returnCollected)} → {s.returnLoss > 0 ? "loss" : "covered"}{" "}
                      {formatMoney(Math.abs(s.returnLoss))}
                    </p>
                  )}

                  <p className="mt-4 text-xs text-slate-500">
                    Courier rates: Dhaka ৳{report.courierRates.insideDhaka}, outside ৳{report.courierRates.outsideDhaka},
                    COD {report.courierRates.codPercent}%.{" "}
                    <Link to="/admin/settings" className="font-bold text-indigo-600">
                      Change
                    </Link>
                  </p>

                  {Object.keys(report.expensesByCategory).length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4 text-xs">
                      <p className="font-bold uppercase text-slate-500">Expenses by category</p>
                      {Object.entries(report.expensesByCategory).map(([key, value]) => (
                        <p key={key} className="mt-1.5 flex justify-between text-slate-600">
                          <span>{categoryLabel[key] || key}</span>
                          <span>{formatMoney(value)}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {report.notCounted.length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
                      <p className="font-bold uppercase">Not counted in profit</p>
                      {report.notCounted.map((row) => (
                        <p key={row.status} className="mt-1.5 flex justify-between capitalize">
                          <span>
                            {row.status} ({row.count})
                          </span>
                          <span>{formatMoney(row.value)}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {productId && (
                    <p className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                      Product view: only this product's sales and its own ad cost are included. General expenses are
                      not split between products.
                    </p>
                  )}
                </section>

                {/* DAILY CHART */}
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
                  <h2 className="text-lg font-extrabold">Daily net profit</h2>
                  <p className="mt-1 text-xs text-slate-500">Green = profit, red = loss. Hover a bar for the amount.</p>
                  <div className="mt-4">
                    <DailyChart daily={report.daily} />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                    <span>{shortDay(report.from)}</span>
                    <span>{shortDay(report.to)}</span>
                  </div>
                </section>
              </div>

              {/* PER PRODUCT */}
              {!productId && report.products.length > 0 && (
                <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <h2 className="border-b border-slate-200 p-6 text-lg font-extrabold">By product</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[800px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="p-4">Product</th>
                          <th className="p-4 text-right">Units</th>
                          <th className="p-4 text-right">Revenue</th>
                          <th className="p-4 text-right">Cost</th>
                          <th className="p-4 text-right">Courier + returns</th>
                          <th className="p-4 text-right">Ad cost</th>
                          <th className="p-4 text-right">ROAS</th>
                          <th className="p-4 text-right">Profit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.products.map((p) => (
                          <tr key={p.productId || p.name}>
                            <td className="p-4 font-semibold">
                              {p.productId ? (
                                <button type="button" onClick={() => setProductId(p.productId)} className="text-left hover:text-indigo-600">
                                  {p.name}
                                </button>
                              ) : (
                                p.name
                              )}
                            </td>
                            <td className="p-4 text-right">{p.units}</td>
                            <td className="p-4 text-right">{formatMoney(p.revenue)}</td>
                            <td className="p-4 text-right">{formatMoney(p.cogs)}</td>
                            <td className="p-4 text-right">{formatMoney(p.courierCost + p.returnLoss)}</td>
                            <td className="p-4 text-right">{formatMoney(p.adCost)}</td>
                            <td className="p-4 text-right">{p.roas !== null ? `${p.roas}x` : "—"}</td>
                            <td className={`p-4 text-right font-bold ${profitClass(p.netProfit)}`}>{formatMoney(p.netProfit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="border-t border-slate-100 p-4 text-xs text-slate-500">
                    Product profit = revenue − product cost − courier &amp; return cost − that product's own ad cost.
                  </p>
                </section>
              )}

              {/* DAILY TABLE */}
              <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <h2 className="border-b border-slate-200 p-6 text-lg font-extrabold">Day by day</h2>
                {activeDays.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">No sales or expenses in this period.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[800px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="p-4">Date</th>
                          <th className="p-4 text-right">Orders</th>
                          <th className="p-4 text-right">Revenue</th>
                          <th className="p-4 text-right">Product cost</th>
                          <th className="p-4 text-right">Courier</th>
                          <th className="p-4 text-right">Returns</th>
                          <th className="p-4 text-right">Ad cost</th>
                          <th className="p-4 text-right">Other</th>
                          <th className="p-4 text-right">Net profit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...activeDays].reverse().map((d) => (
                          <tr key={d.day}>
                            <td className="p-4 font-semibold">{shortDay(d.day)}</td>
                            <td className="p-4 text-right">{d.orders}</td>
                            <td className="p-4 text-right">{formatMoney(d.revenue)}</td>
                            <td className="p-4 text-right">{formatMoney(d.cogs)}</td>
                            <td className="p-4 text-right">{formatMoney(d.courierCost)}</td>
                            <td className="p-4 text-right">{d.returns ? `${d.returns} (−${formatMoney(d.returnLoss)})` : "—"}</td>
                            <td className="p-4 text-right">{formatMoney(d.adCost)}</td>
                            <td className="p-4 text-right">{formatMoney(d.otherExpenses)}</td>
                            <td className={`p-4 text-right font-bold ${profitClass(d.netProfit)}`}>{formatMoney(d.netProfit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )
        )}
      </div>
    </main>
  );
}
