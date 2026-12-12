import DateField from "../components/DateField";
import { CalendarDays } from "lucide-react";
import { presetRange, rangePresets } from "../lib/dates";

// PRESET + CUSTOM DATE RANGE SELECTOR
export default function DateRangePicker({ value, onChange }) {
  const { preset, from, to } = value;

  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
      <label className="col-span-2 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm">
        <CalendarDays size={17} className="text-muted" />
        <select
          value={preset}
          onChange={(event) => {
            const next = event.target.value;
            onChange(next === "custom" ? { preset: next, from, to } : { preset: next, ...presetRange(next) });
          }}
          className="min-w-0 flex-1 bg-transparent font-semibold text-secondary outline-none"
        >
          {rangePresets.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      <DateField
        value={from}
        max={to}
        aria-label="From date"
        onChange={(event) => onChange({ preset: "custom", from: event.target.value, to })}
        className="w-full min-w-0 rounded-xl border border-line bg-surface px-2 py-2.5 text-sm outline-none focus:border-indigo-500 sm:w-auto sm:px-3"
      />
      <span className="hidden text-sm text-muted sm:inline">to</span>
      <DateField
        value={to}
        min={from}
        aria-label="To date"
        onChange={(event) => onChange({ preset: "custom", from, to: event.target.value })}
        className="w-full min-w-0 rounded-xl border border-line bg-surface px-2 py-2.5 text-sm outline-none focus:border-indigo-500 sm:w-auto sm:px-3"
      />
    </div>
  );
}
