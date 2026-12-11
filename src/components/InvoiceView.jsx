import { Link } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import Logo from "./Logo";
import { store } from "../lib/storeConfig";

// STORE DETAILS PRINTED ON EVERY INVOICE
export const STORE = store;

const money = (value) => `৳${Number(value || 0).toLocaleString("en-BD")}`;

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString("en-BD", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";
}

// SHARED PRINTABLE INVOICE (admin + customer)
export default function InvoiceView({ order, items, backTo, backLabel }) {
  const invoiceNo = String(order.id).slice(0, 8).toUpperCase();
  const isPaid = order.payment_status === "paid";
  const discount = Number(order.discount || 0);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 print:bg-white print:p-0">
      {/* CONTROLS (hidden on paper) */}
      <div className="mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={backTo} className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600">
          <ArrowLeft size={17} />
          {backLabel}
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
        >
          <Printer size={17} />
          Download PDF / Print
        </button>
      </div>

      {/* INVOICE PAPER */}
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-sm sm:p-12 print:max-w-none print:rounded-none print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-8">
          <div>
            <div className="flex items-center gap-3">
              <h1>
                <Logo size="lg" />
              </h1>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              {STORE.address}
              <br />
              {[STORE.phone, STORE.email].filter(Boolean).join(" · ")}
            </p>
          </div>

          <div className="text-right">
            <p className="text-sm font-bold uppercase tracking-widest text-indigo-600">Invoice</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">#{invoiceNo}</p>
            <p className="mt-1 text-sm text-slate-500">{formatDate(order.created_at)}</p>
          </div>
        </header>

        <section className="grid gap-6 py-8 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Bill to</p>
            <p className="mt-2 font-bold text-slate-900">{order.customer_name}</p>
            <p className="mt-1 text-sm text-slate-600">{order.phone}</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {order.address}
              <br />
              {[order.upazila, order.district].filter(Boolean).join(", ")}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Payment</p>
            <p className="mt-2 font-bold uppercase text-slate-900">
              {order.payment_method === "cod" ? "Cash on Delivery" : order.payment_method}
            </p>
            <span
              className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold uppercase ${
                isPaid ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {order.payment_status}
            </span>
            <p className="mt-2 text-xs capitalize text-slate-500">Order status: {order.status}</p>
          </div>
        </section>

        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-y border-slate-200 text-xs uppercase text-slate-500">
              <th className="py-3">Product</th>
              <th className="py-3 text-right">Price</th>
              <th className="py-3 text-right">Qty</th>
              <th className="py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, index) => (
              <tr key={item.id || index}>
                <td className="py-4 font-semibold text-slate-900">{item.product_name}</td>
                <td className="py-4 text-right">{money(item.price)}</td>
                <td className="py-4 text-right">{item.quantity}</td>
                <td className="py-4 text-right font-semibold">
                  {money(Number(item.price) * Number(item.quantity))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto mt-6 max-w-xs space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Subtotal</span>
            <span className="font-semibold">{money(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Delivery charge</span>
            <span className="font-semibold">{money(order.delivery_charge)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-green-700">
              <span>Discount</span>
              <span className="font-semibold">−{money(discount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-3 text-base">
            <span className="font-extrabold">Total</span>
            <span className="font-extrabold text-indigo-600">{money(order.total)}</span>
          </div>
          {!isPaid && order.payment_method === "cod" && (
            <p className="pt-1 text-right text-xs font-semibold text-amber-700">
              Amount to pay on delivery: {money(order.total)}
            </p>
          )}
        </div>

        <footer className="mt-12 border-t border-slate-200 pt-6 text-center text-sm text-slate-500">
          <p className="font-semibold text-slate-700">Thank you for shopping with SI Shop!</p>
          <p className="mt-1">Questions? Call {STORE.phone}</p>
        </footer>
      </article>
    </main>
  );
}
