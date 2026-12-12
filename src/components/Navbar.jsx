
import { useState, useRef, useEffect } from "react";
import {
  Search,
  ShoppingCart,
  Menu,
  X,
  ArrowRight,
  ImageIcon,
  UserRound,
} from "lucide-react";
import {
  Link,
  NavLink,
  useNavigate,
} from "react-router-dom";
import { useCart } from "../context/CartContext";
import { formatMoney, useAdminData } from "../context/AdminDataContext";
import { imageSrcSet, optimizeImage } from "../lib/image";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { trackMeta } from "../lib/metaPixel";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const { cartCount, setIsCartOpen } = useCart();

  const { products } = useAdminData();
  const query = searchQuery.trim().toLowerCase();
  const suggestions = query ? products.filter(product => product.isActive && product.name.toLowerCase().includes(query)).slice(0, 5) : [];

  const searchInputRef = useRef(null);
  const searchButtonRef = useRef(null);
  const menuButtonRef = useRef(null);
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
      ? "rounded-xl px-3 py-3 text-base font-medium text-secondary transition hover:bg-mist hover:text-foreground"
      : "rounded-lg px-3 py-2 text-sm font-medium text-secondary transition hover:bg-hover hover:text-brand";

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
            isActive ? "si-nav-active font-semibold text-brand" : ""
          }`
        }
      >
        {link.label}
      </NavLink>
    );
  };

  return (
    <header
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (searchOpen) {
          setSearchOpen(false);
          searchButtonRef.current?.focus();
        } else if (menuOpen) {
          setMenuOpen(false);
          menuButtonRef.current?.focus();
        }
      }}
      className="si-header sticky top-0 z-50 border-b border-line/80 bg-surface/95 backdrop-blur">
      <div className="relative si-container flex h-16 items-center justify-between gap-2 px-3 sm:h-[72px] sm:px-6">

        {/* LOGO */}
        <Link
          to="/"
          onClick={() => setMenuOpen(false)}
          className="shrink-0"
        >
          <Logo />
        </Link>

        {/* DESKTOP NAVIGATION */}
        <nav aria-label="Store navigation" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 lg:flex">
          {links.map((link) => renderNavLink(link))}
        </nav>

        {/* ACTIONS */}
        <div className="si-header-actions ml-auto flex items-center gap-1 sm:gap-3">

          {/* SEARCH BUTTON */}
          <button
            type="button"
            ref={searchButtonRef}
            onClick={() => {
              setSearchOpen((open) => !open);
              setMenuOpen(false);
            }}
            aria-controls={searchOpen ? "store-search" : undefined}
            aria-label={
              searchOpen ? "Close search" : "Search products"
            }
            aria-expanded={searchOpen}
            className="flex size-10 cursor-pointer items-center justify-center rounded-full text-secondary transition hover:bg-hover sm:size-11"
          >
            {searchOpen ? (
              <X
                size={19}
                className="shrink-0 text-secondary"
              />
            ) : (
              <Search
                size={19}
                className="shrink-0 text-secondary"
              />
            )}
          </button>

          <ThemeToggle />
          {/* MY ACCOUNT / ORDERS */}
          <Link
            to="/account"
            aria-label="My account and orders"
            title="My orders"
            className="si-icon-action"
          >
            <UserRound size={23} />
          </Link>

          {/* CART */}
          <button
            type="button"
            id="navbar-cart"
            onClick={() => setIsCartOpen(true)}
            aria-label={`Shopping cart, ${cartCount} items`}
            className="si-icon-action relative"
          >
            <ShoppingCart size={23} />

            {cartCount > 0 && (
              <span className="si-shop-price absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-glow px-1 text-[10px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>

          {/* MOBILE MENU BUTTON */}
          <button
            type="button"
            ref={menuButtonRef}
            onClick={() => {
              setMenuOpen((open) => !open);
              setSearchOpen(false);
            }}
            aria-controls={menuOpen ? "store-navigation-mobile" : undefined}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="si-icon-action si-mobile-menu lg:hidden"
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
        <div id="store-search" className="absolute inset-x-0 top-full z-40 border-t border-line bg-surface px-3 py-3 shadow-lg sm:px-4 sm:py-4">
          <form
            onSubmit={handleSearch}
            role="search"
            className="mx-auto flex max-w-2xl items-center gap-2 rounded-xl border border-line bg-background py-1 pl-3 pr-1 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-2"
          >
            <Search
              size={18}
              className="shrink-0 text-muted"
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
              className="min-w-0 flex-1 bg-transparent py-2 text-base text-foreground outline-none placeholder:text-muted sm:text-sm"
            />

            <button
              type="submit"
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-night px-3 py-2 text-[13px] font-semibold text-white transition hover:bg-night-soft sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2.5 sm:text-sm"
            >
              Search
              <ArrowRight size={15} />
            </button>
          </form>
          {suggestions.length > 0 && (
            <ul aria-label="Matching products" className="mx-auto mt-2 max-h-[50dvh] max-w-2xl overflow-y-auto rounded-xl border border-line bg-background p-1">
              {suggestions.map(product => (
                <li key={product.id}>
                  <Link to={"/product/" + product.slug} onClick={() => setSearchOpen(false)} className="flex items-center gap-3 rounded-lg p-2 text-foreground hover:bg-hover focus-visible:bg-hover">
                    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-surface">
                      {product.image ? (
                        <img src={optimizeImage(product.image, 64)} srcSet={imageSrcSet(product.image, 64)} alt="" className="size-full object-cover" />
                      ) : (
                        <ImageIcon size={18} aria-hidden="true" className="text-muted" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-semibold">{product.name}</span>
                      <span className="mt-0.5 block text-sm font-bold text-foreground">{formatMoney(product.price)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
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
          <nav id="store-navigation-mobile" aria-label="Mobile navigation" className="absolute inset-x-0 top-full flex flex-col gap-1 border-t border-line bg-surface px-4 py-4 shadow-lg lg:hidden">
            {links.map((link) => renderNavLink(link, true))}
          </nav>
        </>
      )}
    </header>
  );
}
