import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Printer } from "lucide-react";

import { adminRequest } from "../lib/adminApi";
import Logo from "../components/Logo";

const UUID_REGEX = /^[0-9a-f-]{36}$/i;

// ONE CARD = A6 (105 × 148 mm). FOUR CARDS FIT ON ONE A4 PAGE.
function Card({ card, order }) {
  const firstName = String(order.customer_name || "").trim();

  return (
    <div className="thank-card relative flex flex-col overflow-hidden border border-dashed border-slate-300 bg-white p-[9mm] text-center print:border-slate-200">
      <div className="absolute inset-x-0 top-0 h-[5mm] bg-night" />

      <div className="mt-[4mm] flex items-center justify-center gap-2">
        <Logo size="md" />
      </div>

      <p className="mt-[7mm] text-[22pt] font-bold text-night">{card.title}</p>

      <p className="mt-[4mm] text-[12pt] font-bold text-slate-900">প্রিয় {firstName},</p>

      <p className="mt-[3mm] whitespace-pre-line text-[10.5pt] leading-relaxed text-slate-700">{card.message}</p>

      {card.offer && (
        <p className="mx-auto mt-[5mm] rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50 px-3 py-2 text-[10pt] font-bold text-indigo-700">
          {card.offer}
        </p>
      )}

      <div className="mt-auto pt-[4mm] text-[8.5pt] text-slate-500">
        <p className="font-semibold">{card.footer}</p>
        <p className="mt-1">Order #{String(order.id).slice(0, 8).toUpperCase()}</p>
      </div>
    </div>
  );
}

export default function ThankYouCards() {
  const [params] = useSearchParams();
  const [card, setCard] = useState(null);
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  const ids = (params.get("ids") || "")
    .split(",")
    .filter((id) => UUID_REGEX.test(id))
    .slice(0, 40);
  const idKey = ids.join(",");

  useEffect(() => {
    const list = idKey ? idKey.split(",") : [];

    if (!list.length) {
      setError("No orders selected.");
      return;
    }

    Promise.all([
      adminRequest("/api/admin/settings/thank-you-card"),
      ...list.map((id) => adminRequest(`/api/admin/orders/${id}`)),
    ])
      .then(([cardData, ...orderData]) => {
        setCard(cardData.card);
        setOrders(orderData.map((data) => data.order));
      })
      .catch((err) => setError(err.message));
  }, [idKey]);

  if (error) {
    return (
      <main className="p-10 text-center">
        <p className="font-semibold text-red-600">{error}</p>
        <Link to="/admin/orders" className="mt-4 inline-block text-indigo-600">
          Back to Orders
        </Link>
      </main>
    );
  }

  if (!orders || !card) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 size={32} className="animate-spin text-indigo-600" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 print:bg-white print:p-0">
      <style>{`
        .thank-card { width: 105mm; height: 148mm; box-sizing: border-box; }
        @media print {
          @page { size: A4; margin: 0; }
          .card-sheet { width: 210mm; gap: 0 !important; }
        }
      `}</style>

      <div className="mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to="/admin/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600">
          <ArrowLeft size={17} />
          Back to Orders
        </Link>
        <p className="text-sm text-slate-600">
          {orders.length} card(s) · 4 per A4 page · cut along the dashed lines
        </p>
        <div className="flex gap-2">
          <Link
            to="/admin/settings"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600"
          >
            Edit text
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
          >
            <Printer size={17} />
            Print
          </button>
        </div>
      </div>

      <div className="card-sheet mx-auto flex max-w-[210mm] flex-wrap gap-3 print:gap-0">
        {orders.map((order) => (
          <Card key={order.id} card={card} order={order} />
        ))}
      </div>
    </main>
  );
}
