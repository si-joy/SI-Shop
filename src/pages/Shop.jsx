
import { useMemo, useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";

import {
  Search,
  SlidersHorizontal,
  PackageSearch,
} from "lucide-react";

import ProductCard from "../components/ProductCard";
import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";
import { inStockFirst } from "../lib/productOrder";

export default function Shop() {
  const { addToCart } = useCart();
  const { products, productsLoading, productsError, fetchProducts } = useAdminData();

  const [searchParams, setSearchParams] = useSearchParams();

  // Read search query from Navbar URL
  const urlSearch = searchParams.get("q") || "";

  const [search, setSearch] = useState(urlSearch);
  const [sortBy, setSortBy] = useState("default");

  // Keep search input updated when Navbar search changes
  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);

  // Only products marked Active in Dashboard
  const activeProducts = useMemo(
    () =>
      products.filter(
        (product) => product.isActive === true
      ),
    [products]
  );

  // Search and sort products
  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    const result = activeProducts.filter((product) =>
      String(product.name || "")
        .toLowerCase()
        .includes(keyword)
    );

    if (sortBy === "price-low") {
      result.sort(
        (a, b) => Number(a.price) - Number(b.price)
      );
    }

    if (sortBy === "price-high") {
      result.sort(
        (a, b) => Number(b.price) - Number(a.price)
      );
    }

    if (sortBy === "name") {
      result.sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }

    // Out-of-stock products always at the end
    return inStockFirst(result);
  }, [activeProducts, search, sortBy]);

  const handleSearchChange = (value) => {
    setSearch(value);

    // Keep URL query synchronized with search field
    if (value.trim()) {
      setSearchParams({ q: value }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const clearSearch = () => {
    setSearch("");
    setSortBy("default");
    setSearchParams({}, { replace: true });
  };

  return (
    <main className="min-h-screen bg-background">

      {/* SHOP HEADER */}
      <section className="si-catalog-head py-10 sm:py-14">
        <div className="si-container">
          <nav aria-label="Breadcrumb" className="text-sm text-secondary"><Link to="/" className="hover:underline">Home</Link><span aria-hidden="true"> / </span><span aria-current="page">Shop</span></nav>
          <h1 className="mt-3 text-3xl font-bold text-foreground sm:text-4xl">All products</h1>
          <p className="mt-2 max-w-xl text-sm text-muted sm:text-base">
            Mood lamps, night lights and smart everyday gadgets — all in one place.
          </p>
        </div>
      </section>

      {/* SHOP CONTENT */}
      <section className="si-container px-4 py-10 sm:px-6 sm:py-14">

        {/* SEARCH & SORT BAR */}
        <div className="si-catalog-controls flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">

          {/* SEARCH */}
          <div className="relative w-full sm:max-w-md">
            <Search
              size={19}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            />

            <input
              type="search"
              aria-label="Search products"
              value={search}
              onChange={(event) =>
                handleSearchChange(event.target.value)
              }
              placeholder="Search products..."
              className="h-12 w-full rounded-xl border border-line bg-background pl-12 pr-4 text-sm text-foreground outline-none transition focus:bg-hover"
            />
          </div>

          {/* SORT */}
          <div className="flex items-center gap-3">
            <SlidersHorizontal
              size={19}
              className="shrink-0 text-brand"
            />

            <label htmlFor="product-sort" className="whitespace-nowrap text-sm font-semibold text-secondary">
              Sort by
            </label>

            <select
              id="product-sort"
              value={sortBy}
              onChange={(event) =>
                setSortBy(event.target.value)
              }
              className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-background px-4 text-sm font-semibold text-secondary outline-none transition focus:border-indigo-500 sm:w-48"
            >
              <option value="default">Newest first</option>
              <option value="price-low">
                Price: low to high
              </option>
              <option value="price-high">
                Price: high to low
              </option>
              <option value="name">
                Name: A–Z
              </option>
            </select>
          </div>

        </div>

        {/* RESULTS COUNT */}
        <div className="mb-6 mt-8 flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 wrap-anywhere text-lg font-semibold text-foreground sm:text-xl">
            {search.trim() ? `"${search.trim()}" results` : "All products"}
          </h2>

          <span aria-live="polite" className="si-shop-price text-sm text-muted">
            {productsLoading ? "Loading products?" : !productsError && filteredProducts.length + (filteredProducts.length === 1 ? " item" : " items")}
          </span>
        </div>

        {/* PRODUCTS GRID */}
        {productsLoading && products.length === 0 ? (
          <div aria-hidden="true" className="si-product-grid">
            {[0, 1, 2, 3].map((slot) => (
              <div key={slot} className="aspect-[3/4] animate-pulse rounded-xl bg-skeleton" />
            ))}
          </div>
        ) : productsError && products.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface p-8 text-center">
            <p role="alert" className="font-semibold text-danger">Products are temporarily unavailable.</p>
            <button type="button" className="mt-4 rounded-lg bg-action px-4 py-2 text-inverse" onClick={() => fetchProducts().catch(() => {})}>
              Try again
            </button>
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="si-product-grid">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-surface px-6 py-20 text-center">

            <PackageSearch
              size={48}
              className="text-slate-300"
            />

            <h3 className="mt-5 text-xl font-bold text-foreground">
              No products found
            </h3>

            <p className="mt-2 text-sm text-muted">
              {search.trim()
                ? "Try a different search."
                : "New products are coming soon."}
            </p>

            {search.trim() && (
              <button
                type="button"
                onClick={clearSearch}
                className="mt-6 rounded-xl bg-night px-6 py-3 text-sm font-semibold text-white transition hover:bg-night-soft"
              >
                View all products
              </button>
            )}
          </div>
        )}

      </section>
    </main>
  );
}
