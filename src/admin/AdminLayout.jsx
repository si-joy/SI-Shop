
import { useEffect, useState } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  Bot,
  LayoutDashboard,
  Package,
  ShoppingBag,
  Settings,
  Menu,
  X,
  ExternalLink,
  Boxes,
  Truck,
  Users,
  Receipt,
  ChartNoAxesColumn,
  UserRound,
  HandCoins,
} from "lucide-react";

import { useAdminData } from "../context/AdminDataContext";
import Logo from "../components/Logo";
import Dialog from "../components/Dialog";
import ThemeToggle from "../components/ThemeToggle";

const menuItems = [
  {
    label: "Overview",
    path: "/admin",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "Products",
    path: "/admin/products",
    icon: Package,
  },
  {
    label: "Orders",
    path: "/admin/orders",
    icon: ShoppingBag,
  },
  {
    label: "Customers",
    path: "/admin/customers",
    icon: UserRound,
  },
  {
    label: "Inventory",
    path: "/admin/inventory",
    icon: Boxes,
  },
  {
    label: "Purchases",
    path: "/admin/purchases",
    icon: Truck,
  },
  {
    label: "Suppliers",
    path: "/admin/suppliers",
    icon: Users,
  },
  {
    label: "Expenses & Ads",
    path: "/admin/expenses",
    icon: Receipt,
  },
  {
    label: "Profit & Loss",
    path: "/admin/reports",
    icon: ChartNoAxesColumn,
  },
  {
    label: "Loans",
    path: "/admin/loans",
    icon: HandCoins,
  },
  {
    label: "Chatbot training", path: "/admin/chatbot", icon: Bot,
  },
  {
    label: "Settings",
    path: "/admin/settings",
    icon: Settings,
  },
];

function Sidebar({ onNavigate }) {
  return (
    <>
      <Link
        to="/admin"
        onClick={onNavigate}
        className="flex items-center gap-3"
      >
        <div>
          <Logo size="sm" />
          <p className="mt-1.5 text-xs text-muted">
            Admin Dashboard
          </p>
        </div>
      </Link>

      <div className="mt-5 hidden items-center justify-between lg:flex"><span className="text-xs font-semibold text-muted">Appearance</span><ThemeToggle /></div>
      <nav aria-label="Admin navigation" className="mt-6 space-y-0.5 lg:mt-10 lg:space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition lg:px-4 lg:py-3 ${
                  isActive
                    ? "bg-selected text-brand"
                    : "text-secondary hover:bg-hover hover:text-brand"
                }`
              }
            >
              <Icon size={18} className="shrink-0" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-5 border-t border-line pt-4 lg:mt-10 lg:pt-5">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-secondary hover:bg-hover hover:text-brand lg:px-4 lg:py-3"
        >
          <ExternalLink size={19} />
          View Store
        </Link>
      </div>
    </>
  );
}

// PHONES: tables become cards. Each cell gets its column name (data-label),
// which the CSS in index.css shows above the value on small screens.
function useMobileTableLabels() {
  useEffect(() => {
    let frame = 0;

    const label = () => {
      frame = 0;
      document
        .querySelectorAll(".admin-shell .overflow-x-auto > table")
        .forEach((table) => {
          const headers = [...table.querySelectorAll(":scope > thead th")].map((th) =>
            th.textContent.trim()
          );

          table.querySelectorAll(":scope > tbody > tr").forEach((row) => {
            [...row.children].forEach((cell, index) => {
              const text = cell.hasAttribute("colspan") ? "" : headers[index] || "";
              if (cell.getAttribute("data-label") !== text) {
                cell.setAttribute("data-label", text);
              }
            });
          });
        });
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(label);
    };

    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
}

export default function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  useMobileTableLabels();

  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [menuOpen]);

  const location = useLocation();
  const { storageError } = useAdminData();

  const pathname = location.pathname;

  const title = pathname.includes("customers")
    ? "Customers"
    : pathname.includes("expenses")
    ? "Expenses"
    : pathname.includes("reports")
    ? "Profit & Loss"
    : pathname.includes("inventory")
    ? "Inventory"
    : pathname.includes("purchases")
    ? "Purchases"
    : pathname.includes("suppliers")
    ? "Suppliers"
    : pathname.includes("products")
    ? "Products"
    : pathname.includes("orders")
    ? "Orders"
    : pathname.includes("loans")
    ? "Loans"
    : pathname.includes("settings")
    ? "Settings"
    : "Overview";

  return (
    <div className="admin-shell min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen">

        {/* DESKTOP SIDEBAR */}
        <aside className="hidden w-64 shrink-0 border-r border-line bg-surface p-6 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto print:hidden">
          <Sidebar />
        </aside>

        {/* MOBILE SIDEBAR */}
        {menuOpen && (
          <Dialog
            id="admin-menu"
            aria-label="Admin navigation"
            onDismiss={() => setMenuOpen(false)}
            className="si-overlay fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-dvh w-[78vw] max-w-72 overflow-y-auto px-4 py-5 lg:hidden"
          >
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="absolute right-3 top-4 rounded-lg p-1.5 text-muted hover:bg-hover"
              >
                <X size={21} />
              </button>

              <Sidebar
                onNavigate={() => setMenuOpen(false)}
              />
            </Dialog>
        )}

        {/* CONTENT */}
        <div className="min-w-0 flex-1">

          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden print:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open admin menu"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? "admin-menu" : undefined}
              className="si-icon-action"
            >
              <Menu size={25} />
            </button>

            <span className="min-w-0 truncate font-bold">
              {title}
            </span>

            <ThemeToggle />
          </header>

          {storageError && (
            <div
              role="alert"
              className="bg-danger-soft px-5 py-3 text-sm font-semibold text-danger"
            >
              {storageError}
            </div>
          )}

          <Outlet />
        </div>

      </div>
    </div>
  );
}
