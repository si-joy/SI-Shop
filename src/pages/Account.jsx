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
  Search,
  MessageCircle,
} from "lucide-react";

import { API_URL } from "../lib/api";

import "./AccountOrders.css";
import { store, whatsappUrl } from "../lib/storeConfig";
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
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  const loadOrders = useCallback(async () => {
    setOrdersError("");
    setLoadingOrders(true);
    try {
      const json = await api("/api/store/account/orders");
      setOrders(json.orders || []);
    } catch (error) {
      if (error.status === 401) setAccount(null);
      else setOrdersError(error.message);
    } finally {
      setLoadingOrders(false);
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
    setFilter("all");
    setQuery("");
    setLoadingOrders(true);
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

  const tabs = [
    ["all", "All orders"], ["processing", "Processing"],
    ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["returned", "Returned"],
  ];
  const matches = (order, key) => key === "all" || (key === "processing"
    ? ["pending", "confirmed", "processing", "shipped"].includes(order.status)
    : order.status === key);
  const needle = query.trim().replace(/^#/, "").toLowerCase();
  const filtered = orders.filter(order => matches(order, filter) && String(order.id).toLowerCase().includes(needle));

  return (
    <main className="si-orders">
      <div className="si-orders-container">
        <header className="so-header">
          <div className="so-heading">
            <h1>My Orders</h1>
            <p>{[account.name, account.phone].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="so-filters" role="group" aria-label="Filter orders">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label} ({orders.filter(order => matches(order, key)).length})
              </button>
            ))}
          </div>
          <div className="so-tools">
            <label className="so-search"><Search size={16} aria-hidden="true" />
              <input type="search" aria-label="Search order ID" placeholder="Search order ID..." value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <button className="so-button" type="button" onClick={logout}><LogOut size={15} /> Log out</button>
          </div>
        </header>
        {ordersError ? <div className="so-empty" role="alert"><p>{ordersError}</p><button className="so-button" onClick={loadOrders}>Try again</button></div>
          : loadingOrders ? <div className="so-empty" role="status"><Loader2 className="animate-spin" size={24} /> Loading orders…</div>
          : filtered.length === 0 ? <div className="so-empty"><Package size={34} /><strong>{orders.length ? "No matching orders" : "No orders yet"}</strong>
              {orders.length ? <button className="so-button" onClick={() => {setQuery(""); setFilter("all");}}>Clear filters</button> : <Link className="so-button so-primary" to="/shop">Browse products</Link>}
            </div>
          : <ul className="so-list">{filtered.map(order => <OrderCard key={order.id} order={order} />)}</ul>}
        {(SUPPORT_PHONE || whatsappUrl) && <aside className="so-support">
          <p>Questions about an order? {SUPPORT_PHONE && <>Call us at <a href={`tel:${SUPPORT_PHONE}`}>{SUPPORT_PHONE}</a></>}</p>
          <div className="so-actions">
            {SUPPORT_PHONE && <a className="so-button" href={`tel:${SUPPORT_PHONE}`}><Phone size={15} /> Call us</a>}
            {whatsappUrl && <a className="so-button" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp</a>}
          </div>
        </aside>}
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

  const stopped = ["cancelled", "returned"].includes(order.status);
  const delivered = order.status === "delivered";
  const timeline = buildTimeline(order, parcelSteps);
  const visible = showAll ? timeline : timeline.slice(0, 3);
  const items = order.items || [];
  const itemCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const tone = stopped ? "danger" : delivered ? "success" : order.status === "processing" || order.status === "confirmed" ? "warning" : "brand";

  return (
    <li className="so-card">
      <div className="so-card-header">
        <div><h2>#{String(order.id).slice(0, 8).toUpperCase()}</h2><p>{formatDate(order.created_at)} · {itemCount} item{itemCount === 1 ? "" : "s"}</p></div>
        <div className="so-meta"><span className={`so-status so-${tone}`}><span aria-hidden="true">●</span> {STATUS_TEXT[order.status] || order.status}</span><span>Cash on delivery</span></div>
      </div>
      <div className="so-card-body">
        <ul className="so-products" aria-label="Ordered products">
          {items.map((item, index) => {
            const content = <><div className="so-thumbnail">{item.image ? <img src={optimizeImage(item.image, 140)} alt="" loading="lazy" decoding="async" onError={e => {e.currentTarget.hidden = true;}} /> : null}<Package size={22} aria-hidden="true" /></div><div className="so-product-info"><strong>{item.name}</strong><p>{money(item.price)} × {item.quantity}</p></div></>;
            return <li key={index}>{item.slug ? <Link className="so-product" to={`/product/${item.slug}`}>{content}</Link> : <div className="so-product">{content}</div>}</li>;
          })}
        </ul>
        <section className="so-tracking" aria-label="Order tracking">
          {loadingParcel && <p className="so-tracking-loading"><Loader2 size={14} className="animate-spin" /> Loading tracking…</p>}
            {stopped && timeline.length <= 1 && <p className={`so-status so-${tone}`}>{STATUS_TEXT[order.status]}</p>}
            <ol className="so-timeline">{visible.map((step, index) => <li key={`${step.text}-${index}`} className={index === 0 ? `so-latest so-${tone}` : ""}><span className="so-dot" aria-hidden="true" /><div><p>{step.text}</p>{(step.riderName || step.riderPhone) && <p className="so-rider">{step.riderName}{step.riderName && step.riderPhone ? " · " : ""}{step.riderPhone && <a href={`tel:${step.riderPhone}`}>{step.riderPhone}</a>}</p>}{step.at && <time>{formatDateTime(step.at)}</time>}</div></li>)}</ol>
            {timeline.length > 3 && <button className="so-more" type="button" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? "Show less" : `See all ${timeline.length} updates`}</button>}
        </section>
        <section className="so-summary" aria-label="Order price summary">
          <dl><div><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div><div><dt>Delivery</dt><dd>{money(order.delivery_charge)}</dd></div>{Number(order.discount) > 0 && <div><dt>Discount</dt><dd>−{money(order.discount)}</dd></div>}<div className="so-total"><dt>Grand Total</dt><dd>{money(order.total)}</dd></div></dl>
          <div className="so-actions">
            <Link className="so-button" to={`/order/${order.id}/invoice`}><FileDown size={15} /> Invoice</Link>
            {order.tracking_code && <a className="so-button" href={`https://steadfast.com.bd/t/${encodeURIComponent(order.tracking_code)}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Track parcel</a>}
            {SUPPORT_PHONE && <a className="so-button so-primary" href={`tel:${SUPPORT_PHONE}`}><Phone size={15} /> Call us</a>}
          </div>
        </section>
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
