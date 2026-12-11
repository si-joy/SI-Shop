// DATE HELPERS (local Bangladesh date as YYYY-MM-DD)
export function isoDay(date = new Date()) {
  return date.toLocaleDateString("en-CA");
}

export function addDays(day, amount) {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + amount);
  return isoDay(date);
}

// QUICK DATE RANGES
export function presetRange(preset) {
  const today = isoDay();
  const now = new Date();

  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const day = addDays(today, -1);
      return { from: day, to: day };
    }
    case "7":
      return { from: addDays(today, -6), to: today };
    case "this_month":
      return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
    case "last_month":
      return {
        from: isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: isoDay(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    case "30":
    default:
      return { from: addDays(today, -29), to: today };
  }
}

export const rangePresets = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "custom", label: "Custom" },
];
