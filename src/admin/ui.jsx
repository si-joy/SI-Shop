// SHARED ADMIN UI PIECES
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";

export function PageHeader({ eyebrow, title, description, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-indigo-600">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:mt-2 sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm text-slate-500">{description}</p>
        )}
      </div>
      {children && <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{children}</div>}
    </div>
  );
}

export function Notice({ error, success }) {
  if (!error && !success) return null;

  return (
    <div
      role={error ? "alert" : "status"}
      className={`mt-6 flex items-start gap-3 rounded-xl border p-4 text-sm font-semibold ${
        error
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-green-200 bg-green-50 text-green-700"
      }`}
    >
      {error ? (
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
      ) : (
        <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
      )}
      <p>{error || success}</p>
    </div>
  );
}

export function StatCard({ label, value, hint, tone = "slate" }) {
  const tones = {
    slate: "text-slate-900",
    blue: "text-indigo-600",
    green: "text-green-700",
    amber: "text-amber-700",
    red: "text-red-600",
  };

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 sm:text-xs">{label}</p>
      <p className={`mt-1.5 break-words text-lg font-extrabold sm:mt-2 sm:text-2xl ${tones[tone] || tones.slate}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Loading({ text = "Loading..." }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
      <Loader2 size={32} className="animate-spin text-indigo-600" />
      <p className="mt-4 text-sm font-semibold text-slate-600">{text}</p>
    </div>
  );
}

export function Empty({ icon: Icon, title, text }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
      {Icon && <Icon size={32} className="text-slate-300" />}
      <h3 className="mt-4 font-bold">{title}</h3>
      {text && <p className="mt-2 max-w-md text-sm text-slate-500">{text}</p>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-950/40 sm:items-start sm:p-8">
      <div
        role="dialog"
        aria-modal="true"
        className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-h-none sm:overflow-visible sm:rounded-2xl sm:p-6 ${
          wide ? "max-w-3xl" : "max-w-lg"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-500 hover:bg-slate-100"
        >
          <X size={20} />
        </button>
        <h2 className="pr-8 text-xl font-extrabold">{title}</h2>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-500 disabled:opacity-50";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-50";
