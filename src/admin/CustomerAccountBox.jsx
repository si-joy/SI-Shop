import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";

import { adminRequest, formatDate } from "../lib/adminApi";
import { inputClass, secondaryButton } from "./ui";

// CUSTOMER WEBSITE ACCOUNT
// Shows whether the customer has a login, and lets the admin set a new
// password when a customer forgets theirs (tell it to them on the phone).
export default function CustomerAccountBox({ phone }) {
  const [account, setAccount] = useState(undefined);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest(`/api/admin/customers/${phone}/account`)
      .then((result) => setAccount(result.account))
      .catch(() => setAccount(null));
  }, [phone]);

  const save = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await adminRequest(`/api/admin/customers/${phone}/password`, {
        method: "PUT",
        body: JSON.stringify({ password }),
      });
      setMessage(result.message || "Password saved.");
      setAccount((current) => ({ ...(current || { created_at: new Date().toISOString() }), verified: true }));
      setPassword("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (account === undefined) return null;

  return (
    <div className="rounded-xl border border-slate-200 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold text-slate-800">
        <KeyRound size={16} />
        Website account
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {account
          ? `Created ${formatDate(account.created_at)}${account.last_login_at ? ` · last login ${formatDate(account.last_login_at)}` : ""} · ${account.verified ? "number verified (sees all orders)" : "not verified yet (sees only its own orders)"}`
          : "No account yet. You can create one by setting a password."}
      </p>

      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={password}
          maxLength={72}
          placeholder="New password (min 6)"
          onChange={(event) => setPassword(event.target.value)}
          className={`${inputClass} mt-0`}
        />
        <button
          type="button"
          onClick={save}
          disabled={saving || password.length < 6}
          className={`${secondaryButton} shrink-0`}
        >
          {saving ? "Saving..." : "Set password"}
        </button>
      </div>

      {message && <p className="mt-2 text-xs font-semibold text-green-700">{message}</p>}
      {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}
