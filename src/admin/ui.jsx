import { useId } from "react";
import Dialog from "../components/Dialog";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";

export function PageHeader({ eyebrow, title, description, children }) {
  return (
    <div className="admin-page-header flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-brand">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:mt-2 sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p>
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
          ? "border-red-200 bg-danger-soft text-danger"
          : "border-green-200 bg-success-soft text-success"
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
    slate: "text-foreground",
    blue: "text-brand",
    green: "text-success",
    amber: "text-warning",
    red: "text-danger",
  };

  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted sm:text-xs">{label}</p>
      <p className={`mt-1.5 break-words text-lg font-extrabold sm:mt-2 sm:text-2xl ${tones[tone] || tones.slate}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Loading({ text = "Loading..." }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
      <Loader2 size={32} className="animate-spin text-brand" />
      <p className="mt-4 text-sm font-semibold text-secondary">{text}</p>
    </div>
  );
}

export function Empty({ icon: Icon, title, text }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
      {Icon && <Icon size={32} className="text-slate-300" />}
      <h3 className="mt-4 font-bold">{title}</h3>
      {text && <p className="mt-2 max-w-md text-sm text-muted">{text}</p>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  const titleId = useId();
  const width = wide ? "max-w-3xl" : "max-w-lg";
  return (
    <Dialog
      aria-labelledby={titleId}
      onDismiss={onClose}
      className={"si-overlay fixed inset-x-0 bottom-0 m-0 mx-auto max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl p-5 sm:inset-y-0 sm:my-auto sm:rounded-2xl sm:p-6 " + width}
    >
      <button type="button" onClick={onClose} aria-label="Close" className="si-icon-action absolute right-3 top-3">
        <X size={20} />
      </button>
      <h2 id={titleId} className="pr-10 text-xl font-bold">{title}</h2>
      <div className="mt-5">{children}</div>
    </Dialog>
  );
}

export const inputClass =
  "mt-1.5 w-full rounded-xl border min-h-11 border-field bg-surface p-3 text-sm focus:border-indigo-500 disabled:opacity-50";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-action px-5 py-3 text-sm font-bold text-inverse transition enabled:hover:bg-action-hover enabled:active:bg-action-active disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold text-secondary transition hover:border-indigo-200 hover:text-brand disabled:opacity-50";
