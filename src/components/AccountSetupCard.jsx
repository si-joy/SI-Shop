import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, Loader2, PackageSearch, X } from "lucide-react";

import { API_URL } from "../lib/api";

// POPUP ON THE ORDER-CONFIRMED SCREEN
// The customer sets a password once; their phone number becomes the login.
// Optional: closing the popup never affects the order.
export default function AccountSetupCard({ orderId }) {
  const [state, setState] = useState("loading"); // loading | new | exists | done | hidden
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);

  // Let the customer see "order confirmed" first, then show the popup
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    fetch(`${API_URL}/api/store/account/for-order/${encodeURIComponent(orderId)}`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then((response) => response.json())
      .then((json) => {
        if (!json?.success) return setState("hidden");
        if (json.loggedIn) return setState("hidden");
        setState(json.hasAccount ? "exists" : "new");
      })
      .catch(() => setState("hidden"));
  }, [orderId]);

  const createAccount = async (event) => {
    event.preventDefault();
    if (saving) return;

    if (password.length < 6) {
      setError("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/store/account/setup`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ orderId, password }),
      });
      const json = await response.json().catch(() => null);

      if (json?.code === "ACCOUNT_EXISTS") {
        setState("exists");
        return;
      }

      if (!response.ok || !json?.success) {
        throw new Error(json?.message || "অ্যাকাউন্ট তৈরি করা যায়নি।");
      }

      setState("done");
    } catch (err) {
      setError(err.message || "অ্যাকাউন্ট তৈরি করা যায়নি।");
    } finally {
      setSaving(false);
    }
  };

  if (state === "loading" || state === "hidden" || !open || !ready) return null;

  const popup = (content) => (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="অর্ডার ট্র্যাক করার অ্যাকাউন্ট"
      onClick={(event) => event.target === event.currentTarget && setOpen(false)}
    >
      <div className="relative w-full max-w-md rounded-t-3xl bg-white p-5 pt-6 shadow-2xl sm:rounded-3xl sm:p-6 sm:pt-7">
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="বন্ধ করুন"
          className="absolute right-3 top-3 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <X size={20} />
        </button>
        {content}
      </div>
    </div>
  );

  if (state === "done") {
    return popup(
      <div className="pr-6 text-left">
        <p className="flex items-center gap-2 text-sm font-bold text-green-800">
          <CheckCircle2 size={18} />
          আপনার অ্যাকাউন্ট তৈরি হয়েছে
        </p>
        <p className="mt-1 text-sm text-green-800/80">
          এখন থেকে মোবাইল নম্বর আর পাসওয়ার্ড দিয়ে লগইন করে সব অর্ডারের অবস্থা দেখতে পারবেন।
        </p>
        <Link
          to="/account"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-green-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-green-700"
        >
          <PackageSearch size={17} />
          আমার অর্ডার দেখুন
        </Link>
      </div>
    );
  }

  if (state === "exists") {
    return popup(
      <div className="pr-6 text-left">
        <p className="text-lg font-bold text-slate-900">এই নম্বরে আপনার অ্যাকাউন্ট আছে</p>
        <p className="mt-1 text-sm text-slate-500">
          লগইন করলে এই অর্ডারসহ আপনার সব অর্ডার এক জায়গায় দেখতে পাবেন।
        </p>
        <Link
          to="/account"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700"
        >
          <PackageSearch size={17} />
          লগইন করে অর্ডার দেখুন
        </Link>
      </div>
    );
  }

  return popup(
    <form onSubmit={createAccount} className="text-left">
      <p className="pr-6 text-lg font-bold text-slate-900">অর্ডার ট্র্যাক করতে একটা পাসওয়ার্ড দিন</p>
      <p className="mt-1 text-sm leading-6 text-slate-500">
        আপনার মোবাইল নম্বরই হবে ইউজারনেম। পরে লগইন করে পার্সেল কোথায় আছে দেখতে পারবেন।
      </p>

      <label htmlFor="account-password" className="mt-4 block text-xs font-semibold text-slate-700">
        পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
      </label>
      <div className="mt-1.5 flex gap-2">
        <div className="relative flex-1">
          <input
            id="account-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            maxLength={72}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-11 text-base outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:px-4 sm:py-3 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          অ্যাকাউন্ট খুলুন
        </button>
      </div>

      {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}

      <button
        type="button"
        onClick={() => setOpen(false)}
        className="mt-4 w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-700"
      >
        এখন না, পরে করব
      </button>
    </form>
  );
}
