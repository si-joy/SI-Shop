import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Eye, EyeOff, TrendingDown, TrendingUp } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest } from "../lib/adminApi";
import { presetRange } from "../lib/dates";

// THIS MONTH + TODAY AT A GLANCE (from the Profit & Loss report)
export default function BusinessSnapshot() {
  const [visible, setVisible] = useState(false);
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
    return <p className="mt-6 rounded-xl bg-warning-soft p-4 text-sm text-warning">Business summary: {error}</p>;
  }

  if (!month || !today) return null;

  const up = month.netProfit >= 0;

  return (
    <section className="mt-8 rounded-2xl border border-line bg-gradient-to-br from-indigo-600 to-indigo-800 p-6 text-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-extrabold">This month</h2>
          <button
            type="button"
            aria-label={visible ? "Hide statistics" : "Show statistics"}
            onClick={() => setVisible(previous => !previous)}
            className="inline-flex size-8 items-center justify-center rounded-md hover:bg-white/15 focus-visible:outline focus-visible:outline-2"
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <Link to="/admin/reports" className="inline-flex items-center gap-1 text-xs font-bold text-indigo-100 hover:text-white">
          Full Profit &amp; Loss
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
        <div>
          <p className="text-xs uppercase text-indigo-200">Revenue</p>
          <p className="mt-1 text-lg font-extrabold sm:text-2xl">{visible ? formatMoney(month.revenue) : "****"}</p>
          <p className="text-xs text-indigo-200">{visible ? month.orders : "****"} orders</p>
        </div>
        <div>
          <p className="text-xs uppercase text-indigo-200">Net profit</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-extrabold sm:text-2xl">
            {visible && (up ? <TrendingUp size={20} /> : <TrendingDown size={20} />)}
            {visible ? formatMoney(month.netProfit) : "****"}
          </p>
          <p className="text-xs text-indigo-200">Margin {visible ? `${month.margin}%` : "****"}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-indigo-200">Ad cost</p>
          <p className="mt-1 text-lg font-extrabold sm:text-2xl">{visible ? formatMoney(month.adCost) : "****"}</p>
          <p className="text-xs text-indigo-200">{!visible ? "ROAS ****" : month.roas !== null ? `ROAS ${month.roas}x` : "No ad cost added"}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-indigo-200">Today</p>
          <p className="mt-1 text-lg font-extrabold sm:text-2xl">{visible ? formatMoney(today.revenue) : "****"}</p>
          <p className="text-xs text-indigo-200">
            {visible ? today.orders : "****"} orders · profit {visible ? formatMoney(today.netProfit) : "****"}
          </p>
        </div>
      </div>

      {visible && month.returns > 0 && (
        <p className="mt-4 text-xs text-indigo-100">
          {month.returns} return(s) this month · loss {formatMoney(Math.max(0, month.returnLoss))}
        </p>
      )}
    </section>
  );
}
