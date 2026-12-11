
import { useState, useRef, useEffect } from "react";
import {
  Search,
  ShoppingCart,
  Menu,
  X,
  ArrowRight,
  UserRound,
} from "lucide-react";
import {
  Link,
  NavLink,
  useNavigate,
} from "react-router-dom";
import { useCart } from "../context/CartContext";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { trackMeta } from "../lib/metaPixel";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const { cartCount, setIsCartOpen } = useCart();

  const searchInputRef = useRef(null);
  const navigate = useNavigate();

  const links = [
    { label: "Home", href: "/" },
    { label: "Shop", href: "/shop" },
    { label: "About", href: "/about" },
    { label: "Contact", href: "/#contact" },
  ];

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  // SEARCH
  const handleSearch = (event) => {
    event.preventDefault();

    const query = searchQuery.trim();
    if (!query) return;

    trackMeta("Search", { search_string: query });
    navigate(`/shop?q=${encodeURIComponent(query)}`);
    setSearchOpen(false);
    setMenuOpen(false);
  };

  // NAVIGATION LINK
  const renderNavLink = (link, mobile = false) => {
    const isSectionLink = link.href.includes("#");

    const className = mobile
      ? "rounded-xl px-3 py-3 text-base font-medium text-slate-700 transition hover:bg-mist hover:text-night"
      : "text-[15px] font-medium text-slate-600 transition hover:text-night";

    if (isSectionLink) {
      return (
        <a
          key={link.label}
          href={link.href}
          onClick={() => setMenuOpen(false)}
          className={className}
        >
          {link.label}
        </a>
      );
    }

    return (
      <NavLink
        key={link.label}
        to={link.href}
        end={link.href === "/"}
        onClick={() => setMenuOpen(false)}
        className={({ isActive }) =>
          `${className} ${
            isActive ? "si-nav-active font-semibold text-glow" : ""
          }`
        }
      >
        {link.label}
      </NavLink>
    );
  };

  return (
    <header className="si-header sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:h-[72px] sm:px-6">

        {/* LOGO */}
        <Link
          to="/"
          onClick={() => setMenuOpen(false)}
          className="shrink-0"
        >
          <Logo />
        </Link>

        {/* DESKTOP NAVIGATION */}
        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-8 lg:flex">
          {links.map((link) => renderNavLink(link))}
        </nav>

        {/* ACTIONS */}
        <div className="ml-auto flex items-center gap-2 sm:gap-4">

          {/* SEARCH BUTTON */}
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label={
              searchOpen ? "Close search" : "Search products"
            }
            aria-expanded={searchOpen}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-mist text-slate-600 transition hover:border-slate-300 hover:bg-white sm:h-11 sm:w-48 sm:justify-between sm:px-4 lg:w-52"
          >
            <span className="hidden truncate text-xs font-medium text-slate-500 sm:block sm:text-sm">
              Search products...
            </span>

            {searchOpen ? (
              <X
                size={19}
                className="shrink-0 text-slate-700"
              />
            ) : (
              <Search
                size={19}
                className="shrink-0 text-slate-700"
              />
            )}
          </button>

          <ThemeToggle />
          {/* MY ACCOUNT / ORDERS */}
          <Link
            to="/account"
            aria-label="My account and orders"
            title="My orders"
            className="text-ink transition hover:text-night-soft"
          >
            <UserRound size={23} />
          </Link>

          {/* CART */}
          <button
            type="button"
            id="navbar-cart"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Shopping cart, ${cartCount} items`}
            className="relative text-ink transition hover:text-night-soft"
          >
            <ShoppingCart size={23} />

            {cartCount > 0 && (
              <span className="si-shop-price absolute -right-2 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-glow px-1 text-[10px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>

          {/* MOBILE MENU BUTTON */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="text-slate-800 lg:hidden"
          >
            {menuOpen ? (
              <X size={24} />
            ) : (
              <Menu size={24} />
            )}
          </button>

        </div>
      </div>

      {/* SEARCH PANEL */}
      {searchOpen && (
        <div className="absolute inset-x-0 top-full z-40 border-t border-slate-100 bg-white px-3 py-3 shadow-lg sm:px-4 sm:py-4">
          <form
            onSubmit={handleSearch}
            role="search"
            className="mx-auto flex max-w-2xl items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-1 pl-3 pr-1 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-2"
          >
            <Search
              size={18}
              className="shrink-0 text-slate-400"
            />

            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) =>
                setSearchQuery(event.target.value)
              }
              placeholder="Lamps, night lights, gadgets..."
              aria-label="Search products"
              className="min-w-0 flex-1 bg-transparent py-2 text-base text-slate-900 outline-none placeholder:text-slate-400 sm:text-sm"
            />

            <button
              type="submit"
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-night px-3 py-2 text-[13px] font-semibold text-white transition hover:bg-night-soft sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-sm"
            >
              Search
              <ArrowRight size={15} />
            </button>
          </form>
        </div>
      )}

      {/* MOBILE NAVIGATION */}
      {/* Opens over the page, so the banner does not move down */}
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-x-0 top-full h-screen cursor-default bg-slate-900/20 lg:hidden"
          />
          <nav className="absolute inset-x-0 top-full flex flex-col gap-1 border-t border-slate-100 bg-white px-4 py-4 shadow-lg lg:hidden">
            {links.map((link) => renderNavLink(link, true))}
          </nav>
        </>
      )}
    </header>
  );
}
