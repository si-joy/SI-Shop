// PERSONAL LOANS
// Money I borrowed from people and money I lent to people, with every
// repayment. Kept apart from the shop: it never touches sales or profit.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  HandCoins,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";

import { formatMoney } from "../context/AdminDataContext";
import { adminRequest, formatDate } from "../lib/adminApi";
import {
  Empty,
  Loading,
  Modal,
  Notice,
  PageHeader,
  inputClass,
  primaryButton,
  secondaryButton,
} from "./ui";

// What each entry means, in plain words
export const ENTRY_TYPES = {
  borrowed: {
    label: "I borrowed",
    short: "Borrowed",
    help: "They gave me money",
    icon: ArrowDownLeft,
    color: "text-red-600",
    chip: "bg-red-50 text-red-700",
  },
  repaid: {
    label: "I paid back",
    short: "Paid back",
    help: "I returned their money",
    icon: ArrowUpRight,
    color: "text-green-700",
    chip: "bg-green-50 text-green-700",
  },
  lent: {
    label: "I lent",
    short: "Lent",
    help: "I gave them money",
    icon: ArrowUpRight,
    color: "text-indigo-600",
    chip: "bg-indigo-50 text-indigo-700",
  },
  received: {
    label: "Got paid back",
    short: "Got back",
    help: "They returned my money",
    icon: ArrowDownLeft,
    color: "text-green-700",
    chip: "bg-green-50 text-green-700",
  },
};

const today = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
};

// "You owe ৳6,000" / "Owes you ৳1,000" / "Settled".
// When money goes both ways, the cut-off (net) amount is shown first.
function BalanceBadge({ person, size = "sm" }) {
  const pad = size === "lg" ? "px-3 py-1 text-sm" : "px-2.5 py-1 text-xs";
  const iOwe = Math.max(person.i_owe, 0);
  const owesMe = Math.max(person.owes_me, 0);
  const net = owesMe - iOwe;

  if (iOwe === 0 && owesMe === 0) {
    return <span className={`shrink-0 rounded-full bg-slate-100 font-bold text-slate-500 ${pad}`}>Settled</span>;
  }

  const both = iOwe > 0 && owesMe > 0;

  return (
    <div className="flex shrink-0 flex-col items-end gap-0.5">
      {net === 0 ? (
        <span className={`rounded-full bg-slate-100 font-bold text-slate-600 ${pad}`}>Even after cut-off</span>
      ) : net < 0 ? (
        <span className={`rounded-full bg-red-50 font-bold text-red-700 ${pad}`}>You owe {formatMoney(-net)}</span>
      ) : (
        <span className={`rounded-full bg-green-50 font-bold text-green-700 ${pad}`}>Owes you {formatMoney(net)}</span>
      )}
      {both && (
        <span className="text-[11px] text-slate-400">
          {formatMoney(iOwe)} − {formatMoney(owesMe)}
        </span>
      )}
    </div>
  );
}

// ADD / EDIT A PERSON
function PersonForm({ person, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: person?.name || "",
    phone: person?.phone || "",
    note: person?.note || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const data = await adminRequest(
        person ? `/api/admin/loans/people/${person.id}` : "/api/admin/loans/people",
        { method: person ? "PUT" : "POST", body: JSON.stringify(form) }
      );
      onSaved(data.person, person ? "Person updated." : "Person added.");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={person ? "Edit person" : "Add person"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm">
        <label className="block font-semibold text-slate-700">
          Name *
          <input required minLength={2} value={form.name} onChange={set("name")} className={inputClass} />
        </label>
        <label className="block font-semibold text-slate-700">
          Phone
          <input type="tel" value={form.phone} onChange={set("phone")} className={inputClass} />
        </label>
        <label className="block font-semibold text-slate-700">
          Note
          <textarea rows={2} value={form.note} onChange={set("note")} className={inputClass} />
        </label>
        {error && <p className="font-semibold text-red-600">{error}</p>}
        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
          {saving ? "Saving..." : "Save"}
        </button>
      </form>
    </Modal>
  );
}

// ADD AN ENTRY: new loan or repayment
function EntryForm({ people, person, presetType = "borrowed", onClose, onSaved }) {
  const [personId, setPersonId] = useState(person?.id || "");
  const [newPerson, setNewPerson] = useState({ name: "", phone: "" });
  const [type, setType] = useState(presetType);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const addingPerson = !person && personId === "new";
  const chosen = person || people.find((item) => item.id === personId);

  // How much is still due for a repayment
  const due =
    chosen && type === "repaid"
      ? Math.max(chosen.i_owe, 0)
      : chosen && type === "received"
        ? Math.max(chosen.owes_me, 0)
        : null;

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      let id = personId;
      if (addingPerson) {
        const created = await adminRequest("/api/admin/loans/people", {
          method: "POST",
          body: JSON.stringify(newPerson),
        });
        id = created.person.id;
      }
      const data = await adminRequest("/api/admin/loans/entries", {
        method: "POST",
        body: JSON.stringify({ person_id: id, type, amount, entry_date: date, note }),
      });
      onSaved(data.person, "Entry saved.");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={person ? `New entry — ${person.name}` : "New entry"} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm">
        {!person && (
          <label className="block font-semibold text-slate-700">
            Person *
            <select
              required
              value={personId}
              onChange={(event) => setPersonId(event.target.value)}
              className={inputClass}
            >
              <option value="">Choose a person</option>
              {people.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.phone ? ` — ${item.phone}` : ""}
                </option>
              ))}
              <option value="new">+ Add a new person</option>
            </select>
          </label>
        )}

        {addingPerson && (
          <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              Name *
              <input
                required
                minLength={2}
                value={newPerson.name}
                onChange={(event) => setNewPerson((p) => ({ ...p, name: event.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Phone
              <input
                type="tel"
                value={newPerson.phone}
                onChange={(event) => setNewPerson((p) => ({ ...p, phone: event.target.value }))}
                className={inputClass}
              />
            </label>
          </div>
        )}

        <fieldset>
          <legend className="font-semibold text-slate-700">What happened? *</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {Object.entries(ENTRY_TYPES).map(([key, meta]) => {
              const Icon = meta.icon;
              const active = type === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setType(key)}
                  aria-pressed={active}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    active ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600" : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span className={`flex items-center gap-1.5 font-bold ${meta.color}`}>
                    <Icon size={15} />
                    {meta.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{meta.help}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="block font-semibold text-slate-700">
          Amount (৳) *
          <input
            required
            type="number"
            min="1"
            step="any"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={inputClass}
          />
        </label>

        {due !== null && (
          <div className="-mt-2 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
            <span className="text-slate-600">
              Still due: <strong className="text-slate-900">{formatMoney(due)}</strong>
            </span>
            {due > 0 && (
              <button type="button" onClick={() => setAmount(String(due))} className="font-bold text-indigo-600">
                Use full amount
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block font-semibold text-slate-700">
            Date
            <input type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value)} className={inputClass} />
          </label>
          <label className="block font-semibold text-slate-700">
            Note
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional" className={inputClass} />
          </label>
        </div>

        {error && <p role="alert" className="font-semibold text-red-600">{error}</p>}

        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
          {saving ? "Saving..." : "Save entry"}
        </button>
      </form>
    </Modal>
  );
}

function ConfirmDelete({ title, text, onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title={title} onClose={() => !busy && onCancel()}>
      <p className="text-sm leading-6 text-slate-600">{text}</p>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
      <div className="mt-5 flex gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className={`${secondaryButton} flex-1`}>
          Keep
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onConfirm();
            } catch (err) {
              setError(err.message);
              setBusy(false);
            }
          }}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
        >
          <Trash2 size={16} />
          Delete
        </button>
      </div>
    </Modal>
  );
}

// ────────────────────────────────────────────────
// LIST OF PEOPLE + TOTALS
// ────────────────────────────────────────────────
function LoanList() {
  const navigate = useNavigate();
  const [people, setPeople] = useState([]);
  const [totals, setTotals] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await adminRequest("/api/admin/loans");
      setPeople(data.people || []);
      setTotals(data.totals || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: people.length,
      owe: people.filter((p) => p.i_owe > 0).length,
      owed: people.filter((p) => p.owes_me > 0).length,
      settled: people.filter((p) => p.i_owe <= 0 && p.owes_me <= 0).length,
    }),
    [people]
  );

  const shown = people.filter((person) => {
    if (filter === "owe" && !(person.i_owe > 0)) return false;
    if (filter === "owed" && !(person.owes_me > 0)) return false;
    if (filter === "settled" && (person.i_owe > 0 || person.owes_me > 0)) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return person.name.toLowerCase().includes(query) || String(person.phone || "").includes(query);
  });

  const net = totals?.net || 0;

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-5xl">
        <PageHeader
          eyebrow="Personal"
          title="Loans"
          description="Money you borrowed and lent. Not counted in the shop's sales or profit."
        >
          <button type="button" onClick={() => setDialog({ kind: "person" })} className={secondaryButton}>
            <UserPlus size={17} />
            Add person
          </button>
          <button type="button" onClick={() => setDialog({ kind: "entry" })} className={primaryButton}>
            <Plus size={17} />
            New entry
          </button>
        </PageHeader>

        <Notice error={error} success={success} />

        {/* TOTALS */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="rounded-2xl border border-red-100 bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-bold text-slate-500">I have to pay</p>
            <p className="mt-1.5 text-lg font-extrabold text-red-600 sm:text-2xl">{formatMoney(totals?.i_owe)}</p>
            <p className="mt-1 text-xs text-slate-500">
              to {counts.owe} {counts.owe === 1 ? "person" : "people"}
              {totals && totals.pay_net !== totals.i_owe ? ` · after cut-off ${formatMoney(totals.pay_net)}` : ""}
            </p>
          </div>
          <div className="rounded-2xl border border-green-100 bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-bold text-slate-500">I will receive</p>
            <p className="mt-1.5 text-lg font-extrabold text-green-700 sm:text-2xl">{formatMoney(totals?.owes_me)}</p>
            <p className="mt-1 text-xs text-slate-500">
              from {counts.owed} {counts.owed === 1 ? "person" : "people"}
              {totals && totals.receive_net !== totals.owes_me ? ` · after cut-off ${formatMoney(totals.receive_net)}` : ""}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1 sm:p-5">
            <p className="text-xs font-bold text-slate-500">Overall</p>
            <p className={`mt-1.5 text-lg font-extrabold sm:text-2xl ${net < 0 ? "text-red-600" : net > 0 ? "text-green-700" : "text-slate-900"}`}>
              {net === 0 ? formatMoney(0) : `${net < 0 ? "−" : "+"}${formatMoney(Math.abs(net))}`}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {net < 0 ? "You owe more than you will receive" : net > 0 ? "You will receive more than you owe" : "Everything is even"}
            </p>
          </div>
        </div>

        {/* FILTERS */}
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Search size={17} className="text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or phone..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {[
              ["all", "All"],
              ["owe", "I owe"],
              ["owed", "Owed to me"],
              ["settled", "Settled"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  filter === key ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label} <span className="opacity-70">{counts[key]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* PEOPLE */}
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <Loading text="Loading loans..." />
          ) : people.length === 0 ? (
            <Empty
              icon={HandCoins}
              title="No loans yet"
              text="Tap “New entry” when you borrow from or lend to someone. Add every payment back the same way."
            />
          ) : shown.length === 0 ? (
            <Empty icon={Search} title="Nobody here" text="Try another filter or search." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {shown.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/admin/loans/${person.id}`)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-slate-50 sm:px-5 sm:py-4"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-600">
                      {person.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-slate-900">{person.name}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {person.phone || "No phone"} · {person.entry_count} {person.entry_count === 1 ? "entry" : "entries"}
                        {person.last_date ? ` · ${formatDate(person.last_date)}` : ""}
                      </span>
                    </span>
                    <BalanceBadge person={person} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {dialog?.kind === "person" && (
        <PersonForm
          onClose={() => setDialog(null)}
          onSaved={(person) => {
            setDialog(null);
            navigate(`/admin/loans/${person.id}`);
          }}
        />
      )}

      {dialog?.kind === "entry" && (
        <EntryForm
          people={people}
          onClose={() => setDialog(null)}
          onSaved={(person, message) => {
            setDialog(null);
            setSuccess(`${message} ${person.name}`);
            load();
          }}
        />
      )}
    </main>
  );
}

function SettleDialog({ person, onCancel, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const iOwe = Math.max(person.i_owe, 0);
  const owesMe = Math.max(person.owes_me, 0);
  const cut = Math.min(iOwe, owesMe);

  return (
    <Modal title="Cut off both sides?" onClose={() => !busy && onCancel()}>
      <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm">
        <p className="flex justify-between"><span className="text-slate-500">You owe {person.name}</span><strong>{formatMoney(iOwe)}</strong></p>
        <p className="flex justify-between"><span className="text-slate-500">{person.name} owes you</span><strong>{formatMoney(owesMe)}</strong></p>
        <p className="flex justify-between border-t border-slate-200 pt-1.5"><span className="text-slate-500">Cancelled on both sides</span><strong>{formatMoney(cut)}</strong></p>
        <p className="flex justify-between font-bold">
          <span>Left after cut-off</span>
          <span className={iOwe > owesMe ? "text-red-600" : iOwe < owesMe ? "text-green-700" : ""}>
            {iOwe > owesMe ? `You pay ${formatMoney(iOwe - owesMe)}` : iOwe < owesMe ? `They pay ${formatMoney(owesMe - iOwe)}` : "Nothing"}
          </span>
        </p>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        This adds “Paid back {formatMoney(cut)}” and “Got paid back {formatMoney(cut)}” to the history, marked “Cut off against each other”. Delete those two entries to undo it.
      </p>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
      <div className="mt-5 flex gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className={`${secondaryButton} flex-1`}>Cancel</button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const data = await adminRequest(`/api/admin/loans/people/${person.id}/settle`, {
                method: "POST",
                body: JSON.stringify({ entry_date: today() }),
              });
              onDone(data.amount);
            } catch (err) {
              setError(err.message);
              setBusy(false);
            }
          }}
          className={`${primaryButton} flex-1`}
        >
          {busy ? "Saving..." : `Cut off ${formatMoney(cut)}`}
        </button>
      </div>
    </Modal>
  );
}

// TYPE AN AMOUNT AND RECORD IT IN ONE TAP
function QuickPayment({ person, onSaved }) {
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  const iOwe = Math.max(person.i_owe, 0);
  const owesMe = Math.max(person.owes_me, 0);
  if (iOwe === 0 && owesMe === 0) return null;

  const record = async (type) => {
    setSaving(type);
    setError("");
    try {
      const data = await adminRequest("/api/admin/loans/entries", {
        method: "POST",
        body: JSON.stringify({ person_id: person.id, type, amount, entry_date: today() }),
      });
      setAmount("");
      setSaving("");
      onSaved(data.person, type === "repaid" ? "Payment saved." : "Money received saved.");
    } catch (err) {
      setError(err.message);
      setSaving("");
    }
  };

  const ready = Number(amount) > 0 && !saving;

  return (
    <div className="mt-4 rounded-xl border border-slate-200 p-3">
      <p className="text-xs font-bold text-slate-600">Record a payment</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          type="number"
          min="1"
          step="any"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="Amount ৳"
          aria-label="Payment amount"
          className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 sm:flex-1"
        />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {iOwe > 0 && (
            <button
              type="button"
              disabled={!ready}
              onClick={() => record("repaid")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-green-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-green-700 disabled:opacity-40 sm:text-sm"
            >
              {saving === "repaid" ? "Saving..." : "I paid"}
            </button>
          )}
          {owesMe > 0 && (
            <button
              type="button"
              disabled={!ready}
              onClick={() => record("received")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-40 sm:text-sm"
            >
              {saving === "received" ? "Saving..." : "They paid me"}
            </button>
          )}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-600">{error}</p>
      ) : (
        <p className="mt-2 text-[11px] text-slate-400">
          Type any amount, even part of it. It is taken off the balance; today&apos;s date is used.
        </p>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────
// ONE PERSON: balance + every entry
// ────────────────────────────────────────────────
function LoanPerson({ id }) {
  const navigate = useNavigate();
  const [person, setPerson] = useState(null);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [dialog, setDialog] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await adminRequest(`/api/admin/loans/people/${id}`);
      setPerson(data.person);
      setEntries(data.entries || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Loading text="Loading..." />;

  if (!person) {
    return (
      <main className="px-3 py-3 sm:p-8 lg:p-10">
        <Notice error={error || "Person not found."} />
        <Link to="/admin/loans" className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-indigo-600">
          <ArrowLeft size={16} /> Back to loans
        </Link>
      </main>
    );
  }

  const iOwe = Math.max(person.i_owe, 0);
  const owesMe = Math.max(person.owes_me, 0);

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-3xl">
        <Link to="/admin/loans" className="inline-flex items-center gap-1 text-sm font-bold text-indigo-600">
          <ArrowLeft size={16} /> All loans
        </Link>

        {/* PERSON */}
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-lg font-extrabold text-indigo-700">
              {person.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-extrabold text-slate-900 sm:text-xl">{person.name}</h2>
              {person.phone ? (
                <a href={`tel:${person.phone}`} className="mt-0.5 inline-flex items-center gap-1 text-sm text-indigo-600">
                  <Phone size={13} /> {person.phone}
                </a>
              ) : (
                <p className="text-sm text-slate-400">No phone</p>
              )}
              {person.note && <p className="mt-1 text-xs text-slate-500">{person.note}</p>}
            </div>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                onClick={() => setDialog({ kind: "edit" })}
                aria-label="Edit person"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <Pencil size={16} />
              </button>
              <button
                type="button"
                onClick={() => setDialog({ kind: "deletePerson" })}
                aria-label="Delete person"
                className="rounded-lg p-2 text-red-500 hover:bg-red-50"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          {/* BALANCE */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className={`rounded-xl p-3 ${iOwe > 0 ? "bg-red-50" : "bg-slate-50"}`}>
              <p className="text-xs font-bold text-slate-500">I have to pay</p>
              <p className={`mt-1 text-lg font-extrabold ${iOwe > 0 ? "text-red-600" : "text-slate-400"}`}>{formatMoney(iOwe)}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Borrowed {formatMoney(person.borrowed)} · paid {formatMoney(person.repaid)}
              </p>
            </div>
            <div className={`rounded-xl p-3 ${owesMe > 0 ? "bg-green-50" : "bg-slate-50"}`}>
              <p className="text-xs font-bold text-slate-500">I will receive</p>
              <p className={`mt-1 text-lg font-extrabold ${owesMe > 0 ? "text-green-700" : "text-slate-400"}`}>{formatMoney(owesMe)}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Lent {formatMoney(person.lent)} · got back {formatMoney(person.received)}
              </p>
            </div>
          </div>

          {/* CUT OFF (katakati) */}
          {iOwe > 0 && owesMe > 0 && (
            <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
              <p className="text-sm text-slate-700">
                After cutting both sides:{" "}
                {iOwe > owesMe ? (
                  <strong className="text-red-600">you pay {formatMoney(iOwe - owesMe)}</strong>
                ) : iOwe < owesMe ? (
                  <strong className="text-green-700">{person.name} pays you {formatMoney(owesMe - iOwe)}</strong>
                ) : (
                  <strong className="text-slate-900">nobody owes anything</strong>
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {formatMoney(iOwe)} you owe − {formatMoney(owesMe)} they owe
              </p>
              <button
                type="button"
                onClick={() => setDialog({ kind: "settle" })}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Cut off {formatMoney(Math.min(iOwe, owesMe))} now
              </button>
            </div>
          )}

          <QuickPayment
            person={person}
            onSaved={(_, message) => {
              setSuccess(message);
              load();
            }}
          />

          {/* QUICK ACTIONS */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(ENTRY_TYPES).map(([key, meta]) => {
              const Icon = meta.icon;
              const disabled =
                (key === "repaid" && iOwe === 0) || (key === "received" && owesMe === 0);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => setDialog({ kind: "entry", type: key })}
                  title={disabled ? "Nothing due" : meta.help}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${meta.color}`}
                >
                  <Icon size={15} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <Notice error={error} success={success} />

        {/* HISTORY */}
        <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h3 className="border-b border-slate-100 px-4 py-3 text-sm font-extrabold text-slate-900 sm:px-5">
            History <span className="font-semibold text-slate-400">({entries.length})</span>
          </h3>
          {entries.length === 0 ? (
            <Empty icon={HandCoins} title="No entries yet" text="Use the buttons above to add the first loan." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {entries.map((entry) => {
                const meta = ENTRY_TYPES[entry.type];
                const Icon = meta.icon;
                return (
                  <li key={entry.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${meta.chip}`}>
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900">{meta.label}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {formatDate(entry.entry_date)}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </span>
                    </span>
                    <span className={`shrink-0 text-sm font-extrabold ${meta.color}`}>{formatMoney(entry.amount)}</span>
                    <button
                      type="button"
                      onClick={() => setDialog({ kind: "deleteEntry", entry })}
                      aria-label="Delete entry"
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {dialog?.kind === "entry" && (
        <EntryForm
          people={[]}
          person={person}
          presetType={dialog.type}
          onClose={() => setDialog(null)}
          onSaved={(_, message) => {
            setDialog(null);
            setSuccess(message);
            load();
          }}
        />
      )}

      {dialog?.kind === "edit" && (
        <PersonForm
          person={person}
          onClose={() => setDialog(null)}
          onSaved={(_, message) => {
            setDialog(null);
            setSuccess(message);
            load();
          }}
        />
      )}

      {dialog?.kind === "deleteEntry" && (
        <ConfirmDelete
          title="Delete this entry?"
          text={`${ENTRY_TYPES[dialog.entry.type].label} ${formatMoney(dialog.entry.amount)} on ${formatDate(dialog.entry.entry_date)}. The balance will be recalculated.`}
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            await adminRequest(`/api/admin/loans/entries/${dialog.entry.id}`, { method: "DELETE" });
            setDialog(null);
            setSuccess("Entry deleted.");
            load();
          }}
        />
      )}

      {dialog?.kind === "settle" && (
        <SettleDialog
          person={person}
          onCancel={() => setDialog(null)}
          onDone={(amount) => {
            setDialog(null);
            setSuccess(`Cut off ${formatMoney(amount)} on both sides.`);
            load();
          }}
        />
      )}

      {dialog?.kind === "deletePerson" && (
        <ConfirmDelete
          title={`Delete ${person.name}?`}
          text={`${person.name} and all ${entries.length} entries will be removed permanently. This cannot be undone.`}
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            await adminRequest(`/api/admin/loans/people/${person.id}`, { method: "DELETE" });
            navigate("/admin/loans", { replace: true });
          }}
        />
      )}
    </main>
  );
}

export default function Loans() {
  const { id } = useParams();
  return id ? <LoanPerson key={id} id={id} /> : <LoanList />;
}
