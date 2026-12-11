import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest } from "../lib/adminApi";
import { presetRange } from "../lib/dates";

// THIS MONTH + TODAY AT A GLANCE (from the Profit & Loss report)
export default function BusinessSnapshot() {
  const [month, setMonth] = useState(null);
  const [today, setToday] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const query = (range) => new URLSearchParams(range).toString();

    Promise.all([
      adminRequest(`/api/admin/reports/profit?${query(presetRange("this_month"))}`),
      adminRequest(`/api/admin/reports/profit?${query(presetRange("today"))}`),
    ])
      .then(([monthData, todayData]) => {
        setMonth(monthData.summary);
        setToday(todayData.summary);
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Business summary: {error}</p>;
  }

  if (!month || !today) return null;

  const up = month.netProfit >= 0;

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-gradient-to-br from-indigo-600 to-indigo-800 p-6 text-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">This month</h2>
        <Link to="/admin/reports" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-100 hover:text-white">
          Full Profit &amp; Loss
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
        <div>
          <p className="text-xs uppercase text-indigo-200">Revenue</p>
          <p className="mt-1 text-lg font-extrabold sm:text-2xl">{formatMoney(month.revenue)}</p>
          <p className="text-xs text-indigo-200">{month.orders} orders</p>
        </div>
        <div>
          <p className="text-xs uppercase text-indigo-200">Net profit</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-extrabold sm:text-2xl">
            {up ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
            {formatMoney(month.netProfit)}
          </p>
          <p className="text-xs text-indigo-200">Margin {month.margin}%</p>
        </div>
        <div>
          <p className="text-xs uppercase text-indigo-200">Ad cost</p>
          <p className="mt-1 text-lg font-extrabold sm:text-2xl">{formatMoney(month.adCost)}</p>
          <p className="text-xs text-indigo-200">{month.roas !== null ? `ROAS ${month.roas}x` : "No ad cost added"}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-indigo-200">Today</p>
          <p className="mt-1 text-lg font-extrabold sm:text-2xl">{formatMoney(today.revenue)}</p>
          <p className="text-xs text-indigo-200">
            {today.orders} orders · profit {formatMoney(today.netProfit)}
          </p>
        </div>
      </div>

      {month.returns > 0 && (
        <p className="mt-4 text-xs text-indigo-100">
          {month.returns} return(s) this month · loss {formatMoney(Math.max(0, month.returnLoss))}
        </p>
      )}
    </section>
  );
}
