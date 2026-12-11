import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
export default function ThemeToggle({ className = "" }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "light");
  useEffect(() => { const sync = () => setTheme(document.documentElement.dataset.theme || "light"); window.addEventListener("si-shop:theme", sync); return () => window.removeEventListener("si-shop:theme", sync); }, []);
  function toggle() { const next = theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = next; try { localStorage.setItem("si-shop-theme", next); } catch { /* storage unavailable */ } setTheme(next); window.dispatchEvent(new Event("si-shop:theme")); }
  return <button type="button" className={`si-theme-toggle ${className}`} onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}</button>;
}
