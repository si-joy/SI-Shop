import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

function iso(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export default function DateField({ value, min, max, required, className, onChange, "aria-label": label }) {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const [month, setMonth] = useState(new Date());
  const year = month.getFullYear();
  const index = month.getMonth();
  const first = new Date(year, index, 1);
  const last = new Date(year, index + 1, 0);
  const today = iso(new Date());

  function open() {
    let initial = value || today;
    if (min && initial < min) initial = min;
    if (max && initial > max) initial = max;
    setMonth(new Date(initial + "T12:00:00"));
    dialog.current.showModal();
  }

  function choose(next) {
    dialog.current.close();
    onChange({ target: { value: next } });
  }

  return <>
    <button type="button" ref={trigger} onClick={open} aria-haspopup="dialog"
      aria-label={label && label + ", " + (value || "Select date")}
      className={className + " inline-flex items-center justify-between gap-2 text-left"}>
      {value ? new Date(value + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "Select date"}
      <CalendarDays size={16} className="shrink-0 text-muted" />
    </button>
    {required && <input type="date" className="sr-only" tabIndex={-1} aria-hidden="true"
      required value={value || ""} min={min} max={max} onChange={onChange}
      onInvalid={(event) => { event.preventDefault(); open(); }} />}
    {createPortal(<dialog ref={dialog} aria-label={label || "Choose date"} className="si-calendar"
      onClose={() => trigger.current?.focus()} onClick={(event) => {
        if (event.target === dialog.current) {
          const box = dialog.current.getBoundingClientRect();
          if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current.close();
        }
      }}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <strong aria-live="polite">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</strong>
        <div className="flex gap-1">
          <button type="button" aria-label="Previous month" disabled={min && iso(first) <= min} onClick={() => setMonth(new Date(year, index - 1, 1))}><ChevronLeft size={17}/></button>
          <button type="button" aria-label="Next month" disabled={max && iso(last) >= max} onClick={() => setMonth(new Date(year, index + 1, 1))}><ChevronRight size={17}/></button>
          <button type="button" aria-label="Close calendar" onClick={() => dialog.current.close()}><X size={17}/></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Su","Mo","Tu","We","Th","Fr","Sa"].map(day => <span className="pb-2 text-xs text-muted" key={day}>{day}</span>)}
        {Array.from({ length: last.getDate() }, (_, i) => {
          const day = iso(new Date(year, index, i + 1));
          return <button type="button" key={day} aria-label={day} aria-pressed={day === value}
            aria-current={day === today ? "date" : undefined} disabled={(min && day < min) || (max && day > max)}
            style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined} onClick={() => choose(day)}>{i + 1}</button>;
        })}
      </div>
      <div className="mt-4 flex justify-between border-t border-line pt-3">
        <button type="button" disabled={(min && today < min) || (max && today > max)} onClick={() => choose(today)}>Today</button>
        {!required && <button type="button" onClick={() => choose("")}>Clear</button>}
      </div>
    </dialog>, document.body)}
  </>;
}
