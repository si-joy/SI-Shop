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
    <main className="min-h-screen bg-subtle px-4 py-8 print:bg-white print:p-0">
      {/* CONTROLS (hidden on paper) */}
      <div className="mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={backTo} className="inline-flex items-center gap-2 text-sm font-semibold text-brand">
          <ArrowLeft size={17} />
          {backLabel}
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-action px-5 py-2.5 text-sm font-bold text-white hover:bg-action-hover"
        >
          <Printer size={17} />
          Download PDF / Print
        </button>
      </div>

      {/* INVOICE PAPER */}
      <article className="mx-auto max-w-3xl rounded-2xl bg-surface p-8 shadow-sm sm:p-12 print:max-w-none print:rounded-none print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-line pb-8">
          <div>
            <div className="flex items-center gap-3">
              <h1>
                <Logo size="lg" />
              </h1>
            </div>
            <p className="mt-3 text-sm leading-6 text-muted">
              {STORE.address}
              <br />
              {[STORE.phone, STORE.email].filter(Boolean).join(" · ")}
            </p>
          </div>

          <div className="text-right">
            <p className="text-sm font-bold uppercase tracking-widest text-brand">Invoice</p>
            <p className="mt-2 text-2xl font-extrabold text-foreground">#{invoiceNo}</p>
            <p className="mt-1 text-sm text-muted">{formatDate(order.created_at)}</p>
          </div>
        </header>

        <section className="grid gap-6 py-8 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Bill to</p>
            <p className="mt-2 font-bold text-foreground">{order.customer_name}</p>
            <p className="mt-1 text-sm text-secondary">{order.phone}</p>
            <p className="mt-1 text-sm leading-6 text-secondary">
              {order.address}
              <br />
              {[order.upazila, order.district].filter(Boolean).join(", ")}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Payment</p>
            <p className="mt-2 font-bold uppercase text-foreground">
              {order.payment_method === "cod" ? "Cash on Delivery" : order.payment_method}
            </p>
            <span
              className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold uppercase ${
                isPaid ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
              }`}
            >
              {order.payment_status}
            </span>
            <p className="mt-2 text-xs capitalize text-muted">Order status: {order.status}</p>
          </div>
        </section>

        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-y border-line text-xs uppercase text-muted">
              <th className="py-3">Product</th>
              <th className="py-3 text-right">Price</th>
              <th className="py-3 text-right">Qty</th>
              <th className="py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item, index) => (
              <tr key={item.id || index}>
                <td className="py-4 font-semibold text-foreground">{item.product_name}</td>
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
            <span className="text-muted">Subtotal</span>
            <span className="font-semibold">{money(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Delivery charge</span>
            <span className="font-semibold">{money(order.delivery_charge)}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-success">
              <span>Discount</span>
              <span className="font-semibold">−{money(discount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-line pt-3 text-base">
            <span className="font-extrabold">Total</span>
            <span className="font-extrabold text-brand">{money(order.total)}</span>
          </div>
          {!isPaid && order.payment_method === "cod" && (
            <p className="pt-1 text-right text-xs font-semibold text-warning">
              Amount to pay on delivery: {money(order.total)}
            </p>
          )}
        </div>

        <footer className="mt-12 border-t border-line pt-6 text-center text-sm text-muted">
          <p className="font-semibold text-secondary">Thank you for shopping with SI Shop!</p>
          <p className="mt-1">Questions? Call {STORE.phone}</p>
        </footer>
      </article>
    </main>
  );
}
