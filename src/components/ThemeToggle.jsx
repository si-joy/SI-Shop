import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const eventName = "si-shop:theme";
const storageKey = "si-shop-theme";
const currentTheme = () => document.documentElement.dataset.theme || "light";

export default function ThemeToggle({ className = "" }) {
  const [theme, setTheme] = useState(currentTheme);

  useEffect(() => {
    const sync = () => setTheme(currentTheme());
    window.addEventListener(eventName, sync);
    return () => window.removeEventListener(eventName, sync);
  }, []);

  function toggle() {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Theme switching still works for this page when storage is unavailable.
    }
    window.dispatchEvent(new Event(eventName));
  }

  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button type="button" className={"si-theme-toggle " + className} onClick={toggle} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
    </button>
  );
}
