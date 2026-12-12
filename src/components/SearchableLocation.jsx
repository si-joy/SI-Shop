
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, MapPin, Search } from "lucide-react";

export default function SearchableLocation({
  label,
  placeholder = "নাম লিখে খুঁজুন...",
  options = [],
  value = "",
  onChange,
  disabled = false,
  required = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
    };
  }, []);

  const normalizedOptions = options.map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : {
          value: String(option.value),
          label: String(option.label ?? option.value),
          keywords: (option.keywords || []).join(" "),
        }
  );

  const search = query.trim().toLocaleLowerCase();

  // Match the name, Bangla name, aliases or a well-known area
  // (e.g. "Mohakhali" finds Banani, "বসুন্ধরা" finds Vatara)
  const filteredOptions = normalizedOptions.filter((option) =>
    `${option.label} ${option.keywords || ""}`
      .toLocaleLowerCase()
      .includes(search)
  );


  const selectLocation = (selectedValue) => {
    onChange?.(selectedValue);
    setQuery("");
    setOpen(false);
  };

  const selectedOption = normalizedOptions.find(
    (option) => option.value === value
  );

  const displayValue = selectedOption?.label || value;

  return (
    <div ref={containerRef} className="relative min-w-0">
      {label && (
        <label className="mb-1.5 block text-sm font-semibold text-secondary sm:mb-2">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}

      {/* SELECT TRIGGER */}
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          setOpen((previous) => !previous);
          setQuery("");
        }}
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border bg-surface px-3.5 text-left text-base transition sm:min-h-12 sm:px-4 sm:text-sm ${
          open
            ? "border-indigo-500 ring-2 ring-indigo-100"
            : "border-line hover:border-slate-300"
        } disabled:cursor-not-allowed disabled:bg-background`}
      >
        <span
          className={`truncate ${
            displayValue ? "text-foreground" : "text-muted"
          }`}
        >
          {displayValue || placeholder}
        </span>

        <ChevronDown
          size={18}
          className={`shrink-0 text-muted transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* DROPDOWN */}
      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">

          {/* SEARCH INPUT */}
          <div className="border-b border-line p-3">
            <div className="flex items-center gap-2 rounded-lg bg-background px-3">
              <Search size={17} className="text-muted" />

              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
  if (event.key === "Enter" && query.trim()) {
    event.preventDefault();

    const typed = query.trim().toLocaleLowerCase();

    // Exact name (English, Bangla or alias) first, then the first match
    // in the list. Only use the typed text if nothing in the list matches.
    const exactOption = normalizedOptions.find(
      (option) =>
        option.label.toLocaleLowerCase() === typed ||
        option.value.toLocaleLowerCase() === typed ||
        String(option.keywords || "")
          .toLocaleLowerCase()
          .split(" ")
          .includes(typed)
    );

    selectLocation(
      exactOption?.value ||
        filteredOptions[0]?.value ||
        query.trim()
    );
  }
}}
                placeholder="বাংলা বা English-এ খুঁজুন..."
                autoFocus
                className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none placeholder:text-muted sm:text-sm"
              />
            </div>
          </div>

          {/* OPTIONS */}
          <div
            role="listbox"
            className="max-h-56 overflow-y-auto p-2"
          >
            {filteredOptions.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={value === option.value}
                key={option.value}
                onClick={() => selectLocation(option.value)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-secondary transition hover:bg-hover hover:text-brand"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin size={15} className="shrink-0 text-muted" />
                  <span className="truncate">{option.label}</span>
                </span>

                {value === option.value && (
                  <Check size={16} className="shrink-0 text-brand" />
                )}
              </button>
            ))}

            {filteredOptions.length === 0 && (
              <p className="px-3 py-3 text-center text-xs text-muted">
                কোনো Location পাওয়া যায়নি।
              </p>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
