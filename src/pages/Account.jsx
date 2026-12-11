import { optimizeImage } from "../lib/image";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  Loader2,
  LogOut,
  Package,
  Phone,
} from "lucide-react";

import { API_URL } from "../lib/api";

import { store } from "../lib/storeConfig";
const SUPPORT_PHONE = store.phone;

const money = (value) => `৳${Number(value || 0).toLocaleString("en-BD")}`;

const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const STATUS_TEXT = {
  pending: "Order placed",
  confirmed: "Processing",
  processing: "Processing",
  shipped: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const json = await response.json().catch(() => null);

  if (!response.ok || !json?.success) {
    const error = new Error(json?.message || "Something went wrong. Please try again.");
    error.status = response.status;
    throw error;
  }

  return json;
}

export default function Account() {
  const [account, setAccount] = useState(undefined); // undefined = loading
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState("");

  const loadOrders = useCallback(async () => {
    setOrdersError("");
    try {
      const json = await api("/api/store/account/orders");
      setOrders(json.orders || []);
    } catch (error) {
      if (error.status === 401) setAccount(null);
      else setOrdersError(error.message);
    }
  }, []);

  useEffect(() => {
    api("/api/store/account/me")
      .then((json) => setAccount(json.account))
      .catch(() => setAccount(null));
  }, []);

  useEffect(() => {
    if (account) loadOrders();
  }, [account, loadOrders]);

  const logout = async () => {
    await api("/api/store/account/logout", { method: "POST" }).catch(() => {});
    setOrders([]);
    setAccount(null);
  };

  if (account === undefined) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="animate-spin text-slate-400" size={28} />
      </main>
    );
  }

  if (!account) {
    return <AuthForm onLogin={setAccount} />;
  }

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-4 sm:px-6 sm:py-10 md:py-14">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-3xl">My orders</h1>
            <p className="mt-0.5 text-xs text-slate-500 sm:mt-1 sm:text-sm">
              {account.name ? `${account.name} · ` : ""}
              {account.phone}
            </p>
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-sm"
          >
            <LogOut size={15} />
            Log out
          </button>
        </div>


        {ordersError && (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            {ordersError}{" "}
            <button type="button" onClick={loadOrders} className="font-bold underline">
              Try again
            </button>
          </div>
        )}

        {!ordersError && orders.length === 0 && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <Package className="mx-auto text-slate-300" size={40} />
            <p className="mt-3 font-semibold text-slate-800">No orders yet</p>
            <Link to="/shop" className="mt-4 inline-block text-sm font-bold text-indigo-600">
              Browse products
            </Link>
          </div>
        )}

        <ul className="mt-4 space-y-3 sm:mt-8 sm:space-y-5">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </ul>

        {SUPPORT_PHONE && <p className="mt-6 text-center text-xs text-slate-500 sm:mt-10 sm:text-sm">
          Questions about an order? Call{" "}
          <a href={`tel:${SUPPORT_PHONE}`} className="font-semibold text-indigo-600">
            {SUPPORT_PHONE}
          </a>
        </p>}
      </div>
    </main>
  );
}

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const timeOf = (value) => {
  const time = new Date(String(value || "").replace(" ", "T")).getTime();
  return Number.isNaN(time) ? 0 : time;
};

// Our own steps, written the way a customer reads them
const OUR_STEP_TEXT = {
  confirmed: "Your order is being packed.",
  processing: "Your order is being packed.",
  shipped: "Handed over to Steadfast courier.",
  delivered: "Delivered. Thank you for shopping with SI Shop!",
  cancelled: "Order cancelled.",
  returned: "Parcel returned.",
};

function buildTimeline(order, parcelSteps) {
  const events = [{ text: "Order placed.", at: order.created_at }];
  const seen = new Set();

  for (const entry of order.history || []) {
    if (!OUR_STEP_TEXT[entry.status] || seen.has(OUR_STEP_TEXT[entry.status])) continue;
    // Steadfast already tells the parcel's story once it has steps
    if (parcelSteps.length && ["shipped", "delivered", "returned"].includes(entry.status)) continue;
    seen.add(OUR_STEP_TEXT[entry.status]);
    const ownDelivery = order.delivery_method === "self";
    const stepText =
      ownDelivery && entry.status === "shipped"
        ? "Out for delivery with SI Shop."
        : ownDelivery && entry.status === "delivered"
          ? "Delivered by SI Shop. Thank you for shopping with us!"
          : OUR_STEP_TEXT[entry.status];
    events.push({ text: stepText, at: entry.at });
  }

  const all = [...events, ...parcelSteps].sort((a, b) => timeOf(b.at) - timeOf(a.at));

  return all;
}

function OrderCard({ order }) {
  const [parcelSteps, setParcelSteps] = useState([]);
  const [loadingParcel, setLoadingParcel] = useState(Boolean(order.has_parcel));
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!order.has_parcel) return;
    let active = true;
    api(`/api/store/account/orders/${order.id}/tracking`)
      .then((json) => active && setParcelSteps(json.steps || []))
      .catch(() => {})
      .finally(() => active && setLoadingParcel(false));
    return () => {
      active = false;
    };
  }, [order.id, order.has_parcel]);

  const stopped = order.status === "cancelled" || order.status === "returned";
  const delivered = order.status === "delivered";
  const timeline = buildTimeline(order, parcelSteps);
  const visible = showAll ? timeline : timeline.slice(0, 3);
  const itemCount = order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  return (
    <li className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* HEADER */}
      <div className="flex items-center justify-between gap-3 px-3.5 pt-3.5 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <p className="text-[13px] font-bold tracking-tight text-slate-900 sm:text-sm">
            #{order.id.slice(0, 8).toUpperCase()}
          </p>
          <p className="text-[11px] text-slate-500 sm:text-xs">
            {formatDate(order.created_at)} · {itemCount} item{itemCount === 1 ? "" : "s"}
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold sm:text-xs ${
            stopped
              ? "bg-red-50 text-red-700"
              : delivered
                ? "bg-emerald-50 text-emerald-700"
                : "bg-indigo-50 text-indigo-700"
          }`}
        >
          {STATUS_TEXT[order.status] || order.status}
        </span>
      </div>

      {/* ITEMS */}
      <ul className="mt-3 space-y-2.5 px-3.5 sm:px-5">
        {order.items.map((item, index) => {
          const content = (
            <>
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50 sm:h-16 sm:w-16">
                {item.image ? (
                  <img src={optimizeImage(item.image, 140)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                ) : (
                  <Package className="m-auto mt-4 text-slate-300" size={22} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-slate-800 sm:text-sm">
                  {item.name}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {money(item.price)} × {item.quantity}
                </p>
              </div>
              <p className="shrink-0 self-start text-[13px] font-bold text-slate-900 sm:text-sm">
                {money(Number(item.price) * Number(item.quantity))}
              </p>
            </>
          );

          return (
            <li key={index}>
              {item.slug ? (
                <Link to={`/product/${item.slug}`} className="flex items-center gap-3">
                  {content}
                </Link>
              ) : (
                <div className="flex items-center gap-3">{content}</div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mx-3.5 mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 sm:mx-5">
        <span className="text-[11px] text-slate-500 sm:text-xs">
          Incl. {money(order.delivery_charge)} delivery
          {Number(order.discount) > 0 ? ` · ${money(order.discount)} off` : ""} · Cash on delivery
        </span>
        <strong className="text-sm text-slate-900">{money(order.total)}</strong>
      </div>

      {/* TRACKING */}
      <div className="mt-4 border-t border-slate-100 px-3.5 py-3.5 sm:px-5 sm:py-4">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-bold text-slate-900 sm:text-sm">Tracking updates</p>
          {loadingParcel && <Loader2 size={14} className="animate-spin text-slate-400" />}
        </div>

        <ol className="mt-3">
          {visible.map((step, index) => {
            const latest = index === 0;
            const last = index === visible.length - 1;
            const dot = latest
              ? stopped
                ? "border-red-500 bg-red-500"
                : delivered
                  ? "border-emerald-500 bg-emerald-500"
                  : "border-indigo-600 bg-indigo-600"
              : "border-slate-300 bg-white";

            return (
              <li key={`${step.text}-${index}`} className="relative flex gap-3 pb-3.5 last:pb-0">
                {!last && <span className="absolute left-[6px] top-4 h-full w-px bg-slate-200" />}
                <span className={`relative mt-1 h-[13px] w-[13px] shrink-0 rounded-full border-2 ${dot}`}>
                  {latest && !stopped && !delivered && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-indigo-400 opacity-40" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[13px] leading-snug sm:text-sm ${
                      latest ? "font-semibold text-slate-900" : "text-slate-600"
                    }`}
                  >
                    {step.text}
                  </p>
                  {(step.riderName || step.riderPhone) && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      {step.riderName}
                      {step.riderName && step.riderPhone ? " · " : ""}
                      {step.riderPhone && (
                        <a href={`tel:${step.riderPhone}`} className="font-semibold text-emerald-700">
                          {step.riderPhone}
                        </a>
                      )}
                    </p>
                  )}
                  {step.at && (
                    <p className="mt-0.5 text-[11px] text-slate-400">{formatDateTime(step.at)}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {timeline.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAll((value) => !value)}
            className="mt-2 ml-6 text-xs font-bold text-indigo-600"
          >
            {showAll ? "Show less" : `See all ${timeline.length} updates`}
          </button>
        )}
      </div>

      {/* ACTIONS */}
      <div className="flex gap-2 border-t border-slate-100 px-3.5 py-2.5 sm:px-5 sm:py-3">
        <Link
          to={`/order/${order.id}/invoice`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 sm:flex-none sm:text-sm"
        >
          <FileDown size={15} />
          Invoice
        </Link>

        {order.tracking_code && (
          <a
            href={`https://steadfast.com.bd/t/${encodeURIComponent(order.tracking_code)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 sm:flex-none sm:text-sm"
          >
            <ExternalLink size={15} />
            Steadfast page
          </a>
        )}

        {SUPPORT_PHONE && <a
          href={`tel:${SUPPORT_PHONE}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 sm:flex-none sm:text-sm"
        >
          <Phone size={15} />
          Call us
        </a>}
      </div>
    </li>
  );
}

function AuthForm({ onLogin }) {
  const [mode, setMode] = useState("signup"); // signup | login
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isSignup = mode === "signup";

  const switchMode = (next) => {
    setMode(next);
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;

    if (isSignup && name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }

    if (!/^01[3-9][0-9]{8}$/.test(phone.trim())) {
      setError("Enter your 11-digit mobile number (01XXXXXXXXX).");
      return;
    }

    if (isSignup && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const json = await api(`/api/store/account/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        body: JSON.stringify(
          isSignup
            ? { name: name.trim(), phone: phone.trim(), password }
            : { phone: phone.trim(), password }
        ),
      });
      onLogin(json.account);
    } catch (err) {
      if (isSignup && err.status === 409) {
        setMode("login");
        setError("This number already has an account. Log in with your password.");
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:px-4 sm:py-3 sm:text-sm";

  const tabClass = (active) =>
    `flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
      active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
    }`;

  return (
    <main className="flex min-h-[75vh] items-start justify-center bg-slate-50 px-3 py-5 sm:items-center sm:px-4 sm:py-14">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:rounded-3xl sm:p-9"
      >
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={isSignup}
            onClick={() => switchMode("signup")}
            className={tabClass(isSignup)}
          >
            Sign up
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isSignup}
            onClick={() => switchMode("login")}
            className={tabClass(!isSignup)}
          >
            Log in
          </button>
        </div>

        <h1 className="mt-5 text-xl font-bold text-slate-900 sm:mt-6 sm:text-2xl">
          {isSignup ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {isSignup
            ? "Track all your orders in one place."
            : "Log in with your mobile number and password."}
        </p>

        {isSignup && (
          <>
            <label htmlFor="auth-name" className="mt-5 block text-sm font-semibold text-slate-700">
              Your name
            </label>
            <input
              id="auth-name"
              type="text"
              autoComplete="name"
              maxLength={150}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={`mt-1.5 ${inputClass}`}
            />
          </>
        )}

        <label
          htmlFor="auth-phone"
          className={`${isSignup ? "mt-3.5" : "mt-5"} block text-sm font-semibold text-slate-700`}
        >
          Mobile number
        </label>
        <input
          id="auth-phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="01XXXXXXXXX"
          maxLength={11}
          value={phone}
          onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
          className={`mt-1.5 ${inputClass}`}
        />

        <label htmlFor="auth-password" className="mt-3.5 block text-sm font-semibold text-slate-700">
          {isSignup ? "Choose a password (min 6 characters)" : "Password"}
        </label>
        <div className="relative mt-1.5">
          <input
            id="auth-password"
            type={showPassword ? "text" : "password"}
            autoComplete={isSignup ? "new-password" : "current-password"}
            maxLength={72}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={`${inputClass} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="si-shop-cta mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition sm:mt-6 sm:py-3.5"
        >
          {loading && <Loader2 size={17} className="animate-spin" />}
          {isSignup ? "Create account" : "Log in"}
        </button>

        <p className="mt-5 text-center text-sm text-slate-500">
          {isSignup ? "Already have an account? " : "New here? "}
          <button
            type="button"
            onClick={() => switchMode(isSignup ? "login" : "signup")}
            className="font-semibold text-indigo-600"
          >
            {isSignup ? "Log in" : "Create an account"}
          </button>
        </p>

        {!isSignup && SUPPORT_PHONE && (
          <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-500">
            Forgot your password? Call{" "}
            <a href={`tel:${SUPPORT_PHONE}`} className="font-semibold text-indigo-600">
              {SUPPORT_PHONE}
            </a>{" "}
            and we will set a new one.
          </p>
        )}
      </form>
    </main>
  );
}
