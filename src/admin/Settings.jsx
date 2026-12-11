import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DatabaseBackup, Heart, Settings as SettingsIcon, Truck } from "lucide-react";

import { adminRequest } from "../lib/adminApi";
import { API_URL } from "../lib/api";
import { Loading, Notice, inputClass, primaryButton } from "./ui";

const fields = [
  {
    key: "insideDhaka",
    label: "Courier charge inside Dhaka (৳)",
    hint: "What the courier charges you per parcel inside Dhaka.",
  },
  {
    key: "outsideDhaka",
    label: "Courier charge outside Dhaka (৳)",
    hint: "What the courier charges you per parcel outside Dhaka.",
  },
  {
    key: "returnCharge",
    label: "Extra charge on returns (৳)",
    hint: "Extra fee the courier takes when a parcel comes back. 0 if none.",
  },
  {
    key: "codPercent",
    label: "COD charge (%)",
    hint: "Cash collection fee on the amount collected. Steadfast usually 1%.",
  },
];

const cardFields = [
  { key: "title", label: "Title", rows: 1 },
  { key: "message", label: "Message", rows: 4 },
  { key: "offer", label: "Offer (optional, e.g. next order discount code)", rows: 1 },
  { key: "footer", label: "Footer (Facebook page / phone)", rows: 1 },
];

// THANK YOU CARD TEXT
function CardSettings() {
  const [card, setCard] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    adminRequest("/api/admin/settings/thank-you-card")
      .then((data) => setCard(data.card))
      .catch((err) => setError(err.message));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const data = await adminRequest("/api/admin/settings/thank-you-card", {
        method: "PUT",
        body: JSON.stringify(card),
      });
      setCard(data.card);
      setSuccess(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <Heart size={20} className="text-pink-600" />
        Thank you card
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        Printed with each customer's name. Print from an order page or{" "}
        <Link to="/admin/orders" className="font-bold text-indigo-600">
          Orders → Print Cards
        </Link>
        .
      </p>

      <Notice error={error} success={success} />

      {!card ? (
        !error && <Loading />
      ) : (
        <form onSubmit={save} className="mt-6 space-y-4">
          {cardFields.map((field) => (
            <label key={field.key} className="block text-sm font-semibold text-slate-700">
              {field.label}
              <textarea
                rows={field.rows}
                value={card[field.key] || ""}
                onChange={(event) => setCard((previous) => ({ ...previous, [field.key]: event.target.value }))}
                className={inputClass}
              />
            </label>
          ))}
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? "Saving..." : "Save Card Text"}
          </button>
        </form>
      )}
    </section>
  );
}

export default function Settings() {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    adminRequest("/api/admin/settings/courier-costs")
      .then((data) => setForm(data.settings))
      .catch((err) => setError(err.message));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const data = await adminRequest("/api/admin/settings/courier-costs", {
        method: "PUT",
        body: JSON.stringify(form),
      });
      setForm(data.settings);
      setSuccess(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-4xl">
        <p className="text-sm font-semibold text-indigo-600">Store Management</p>
        <h1 className="mt-2 flex items-center gap-3 text-3xl font-extrabold">
          <SettingsIcon className="text-indigo-600" />
          Settings
        </h1>

        <Notice error={error} success={success} />

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Truck size={20} className="text-indigo-600" />
            Courier charges
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Used to calculate delivery cost and return loss in the Profit &amp; Loss report. If the courier charged a
            different amount for one order, change it on that order's page.
          </p>

          {!form ? (
            !error && <Loading />
          ) : (
            <form onSubmit={save} className="mt-6 grid gap-5 sm:grid-cols-2">
              {fields.map((field) => (
                <label key={field.key} className="block text-sm font-semibold text-slate-700">
                  {field.label}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form[field.key]}
                    onChange={(event) => setForm((previous) => ({ ...previous, [field.key]: event.target.value }))}
                    className={inputClass}
                  />
                  <span className="mt-1 block text-xs font-normal text-slate-500">{field.hint}</span>
                </label>
              ))}

              <div className="sm:col-span-2">
                <button type="submit" disabled={saving} className={primaryButton}>
                  {saving ? "Saving..." : "Save Courier Charges"}
                </button>
              </div>
            </form>
          )}
        </section>

        <CardSettings />

        {/* BACKUP */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <DatabaseBackup size={20} className="text-indigo-600" />
            Backup
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            A full copy of the database (orders, customers, products, expenses, loans) is saved on GitHub
            every night and kept for 30 days. Download a copy here any time, for example before a big change.
            Keep the file private: it has customer details.
          </p>
          <a
            href={`${API_URL}/api/admin/backup`}
            className={`${primaryButton} mt-4`}
          >
            <DatabaseBackup size={17} />
            Download backup
          </a>
        </section>
      </div>
    </main>
  );
}
