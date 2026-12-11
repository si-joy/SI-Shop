import { useCallback, useEffect, useState } from "react";
import { Pencil, Phone, Plus, Users } from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest, formatDate } from "../lib/adminApi";
import { Empty, Loading, Modal, Notice, PageHeader, inputClass, primaryButton } from "./ui";

const blank = { name: "", phone: "", address: "", note: "", is_active: true };

function SupplierForm({ supplier, onClose, onSaved }) {
  const [form, setForm] = useState(supplier || blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (event) =>
    setForm((previous) => ({
      ...previous,
      [field]: event.target.type === "checkbox" ? event.target.checked : event.target.value,
    }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await adminRequest(supplier ? `/api/admin/suppliers/${supplier.id}` : "/api/admin/suppliers", {
        method: supplier ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      onSaved(supplier ? "Supplier updated." : "Supplier added.");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={supplier ? "Edit supplier" : "Add supplier"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm">
        <label className="block font-semibold text-slate-700">
          Name *
          <input required minLength={2} value={form.name} onChange={set("name")} className={inputClass} />
        </label>
        <label className="block font-semibold text-slate-700">
          Phone
          <input type="tel" value={form.phone || ""} onChange={set("phone")} className={inputClass} />
        </label>
        <label className="block font-semibold text-slate-700">
          Address
          <input value={form.address || ""} onChange={set("address")} className={inputClass} />
        </label>
        <label className="block font-semibold text-slate-700">
          Note
          <textarea rows={3} value={form.note || ""} onChange={set("note")} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 font-semibold text-slate-700">
          <input type="checkbox" checked={form.is_active} onChange={set("is_active")} />
          Active supplier
        </label>
        {error && <p className="font-semibold text-red-600">{error}</p>}
        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
          {saving ? "Saving..." : "Save Supplier"}
        </button>
      </form>
    </Modal>
  );
}

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await adminRequest("/api/admin/suppliers");
      setSuppliers(data.suppliers || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">
        <PageHeader eyebrow="Inventory Management" title="Suppliers" description="People and shops you buy stock from.">
          <button type="button" onClick={() => setEditing("new")} className={primaryButton}>
            <Plus size={17} />
            Add Supplier
          </button>
        </PageHeader>

        <Notice error={error} success={success} />

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <Loading text="Loading suppliers..." />
          ) : suppliers.length === 0 ? (
            <Empty icon={Users} title="No suppliers yet" text="Add the shops or wholesalers you buy from." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Supplier</th>
                    <th className="p-4">Phone</th>
                    <th className="p-4 text-right">Purchases</th>
                    <th className="p-4 text-right">Total bought</th>
                    <th className="p-4">Last purchase</th>
                    <th className="p-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {suppliers.map((supplier) => (
                    <tr key={supplier.id} className={supplier.is_active ? "" : "opacity-50"}>
                      <td className="p-4">
                        <p className="font-semibold text-slate-900">{supplier.name}</p>
                        {supplier.address && <p className="text-xs text-slate-500">{supplier.address}</p>}
                      </td>
                      <td className="p-4">
                        {supplier.phone ? (
                          <a href={`tel:${supplier.phone}`} className="inline-flex items-center gap-1 text-indigo-600">
                            <Phone size={13} />
                            {supplier.phone}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-4 text-right">{supplier.purchase_count}</td>
                      <td className="p-4 text-right font-bold">{formatMoney(supplier.total_purchased)}</td>
                      <td className="p-4">{formatDate(supplier.last_purchase_date)}</td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => setEditing(supplier)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline"
                        >
                          <Pencil size={13} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {editing && (
        <SupplierForm
          supplier={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            setSuccess(message);
            load();
          }}
        />
      )}
    </main>
  );
}
