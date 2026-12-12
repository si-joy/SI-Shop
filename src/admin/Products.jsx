import { adminRequest } from "../lib/adminApi";
import { optimizeImage } from "../lib/image";

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  Package,
  Plus,
  Search,
  Pencil,
  Trash2,
  Star,
  Inbox,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import {
  useAdminData,
  formatMoney,
} from "../context/AdminDataContext";

const filters = [
  "All",
  "Active",
  "Inactive",
  "Featured",
  "Low Stock",
];

export default function Products() {
  const {
    products,
    deleteProduct,
    updateProduct,
    productsLoading,
    productsError,
    fetchProducts,
  } = useAdminData();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [compression, setCompression] = useState(null);

  async function compressImages() {
    if (compression) return;
    const sources = [...new Set(products.flatMap(p => [p.image, ...p.images]).filter(Boolean))];
    setError("");
    setSuccess("");
    let compressed = 0;
    let skipped = 0;
    let failed = 0;
    let reason = "";
    try {
      for (const [index, source] of sources.entries()) {
        setCompression({ current: index + 1, total: sources.length });
        try {
          const result = await adminRequest("/api/admin/products/compress-image", {
            method: "POST", body: JSON.stringify({ source }),
          });
          if (result.status === "compressed") compressed++;
          else skipped++;
        } catch (err) {
          failed++;
          reason = err.message;
          if ([401, 403, 404, 429].includes(err.status)) break;
        }
      }
      const summary = sources.length ? `Compressed: ${compressed}. Skipped: ${skipped}. Failed: ${failed}.` : "No product images found.";
      if (failed) setError(summary + " Remaining: " + (sources.length - compressed - skipped - failed) + ". " + reason);
      else setSuccess(summary);
      await fetchProducts();
    } finally {
      setCompression(null);
    }
  }

  // Track which product is currently updating
  const [pendingIds, setPendingIds] = useState({});

  // Prevent duplicate requests immediately
  const pendingSet = useMemo(
    () => new Set(),
    []
  );

  // FILTER PRODUCTS
  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch = String(
        product.name || ""
      )
        .toLowerCase()
        .includes(query.trim().toLowerCase());

      if (!matchesSearch) return false;

      if (filter === "Active") {
        return product.isActive;
      }

      if (filter === "Inactive") {
        return !product.isActive;
      }

      if (filter === "Featured") {
        return product.isFeatured;
      }

      if (filter === "Low Stock") {
        return Number(product.stock) <= 5;
      }

      return true;
    });
  }, [products, query, filter]);

  // START PRODUCT REQUEST
  const startPending = (id) => {
    const key = String(id);

    if (pendingSet.has(key)) {
      return false;
    }

    pendingSet.add(key);

    setPendingIds((previous) => ({
      ...previous,
      [key]: true,
    }));

    return true;
  };

  // FINISH PRODUCT REQUEST
  const stopPending = (id) => {
    const key = String(id);

    pendingSet.delete(key);

    setPendingIds((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

// UPDATE PRODUCT STATUS IN NEON
  const handleToggle = async (
    product,
    field
  ) => {
    if (!startPending(product.id)) return;

    setError("");
    setSuccess("");

    try {
      await updateProduct(product.id, {
        [field]: !product[field],
      });

      setSuccess(
        field === "isActive"
          ? `"${product.name}" visibility updated successfully.`
          : `"${product.name}" featured status updated successfully.`
      );
    } catch (err) {
      console.error(
        "Product update failed:",
        err
      );

      setError(
        err.message ||
          "Unable to update product. Please try again."
      );
    } finally {
      stopPending(product.id);
    }
  };

 // DELETE PRODUCT FROM NEON
  const handleDelete = async (product) => {
    if (pendingSet.has(String(product.id))) {
      return;
    }

    const confirmed = window.confirm(
      `Permanently delete "${product.name}" from the catalog?\n\nPast orders will keep the recorded product name, price and quantity. The product’s stock movement history will be removed. This action cannot be undone.`
    );

    if (!confirmed) return;

    if (!startPending(product.id)) return;

    setError("");
    setSuccess("");

    try {
      await deleteProduct(product.id, { confirmed: true });

      setSuccess(
        `"${product.name}" deleted successfully.`
      );
    } catch (err) {
      console.error(
        "Product delete failed:",
        err
      );

      setError(
        err.message ||
          "Unable to delete product. Please try again."
      );
    } finally {
      stopPending(product.id);
    }
  };

  // RETRY DATABASE LOAD
  const handleRefresh = async () => {
    setError("");
    setSuccess("");

    try {
      await fetchProducts();
    } catch (err) {
      setError(
        err.message ||
          "Unable to refresh products."
      );
    }
  };

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-brand">
              Product Management
            </p>

            <h1 className="mt-2 text-3xl font-extrabold">
              Products
            </h1>

            <p className="mt-2 text-sm text-muted">
              Manage products, prices, stock and visibility.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">

            <button type="button" onClick={compressImages} disabled={Boolean(compression) || productsLoading || Boolean(productsError)}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold text-secondary hover:bg-hover disabled:opacity-50">
              {compression && <Loader2 size={16} className="animate-spin" />}
              <span aria-live="polite">{compression ? `Compressing ${compression.current} of ${compression.total}…` : "Compress all images"}</span>
            </button>
            {/* REFRESH */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={productsLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold text-secondary transition hover:bg-hover disabled:opacity-50"
            >
              <RefreshCw
                size={18}
                className={
                  productsLoading
                    ? "animate-spin"
                    : ""
                }
              />
              Refresh
            </button>

            {/* ADD PRODUCT */}
            <Link
              to="/admin/products/new"
              className="inline-flex items-center gap-2 rounded-xl bg-action px-5 py-3 text-sm font-bold text-white hover:bg-action-hover"
            >
              <Plus size={19} />
              Add Product
            </Link>

          </div>
        </div>

        {/* ERROR MESSAGE */}
        {(error || productsError) && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-danger-soft p-4 text-sm font-semibold text-danger"
          >
            <AlertCircle
              size={19}
              className="mt-0.5 shrink-0"
            />

            <span>
              {error || productsError}
            </span>
          </div>
        )}

        {/* SUCCESS MESSAGE */}
        {success && !error && (
          <div
            role="status"
            className="mt-6 rounded-xl border border-green-200 bg-success-soft p-4 text-sm font-semibold text-success"
          >
            {success}
          </div>
        )}

        {/* SEARCH AND FILTER */}
        <div className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">

            <label className="flex w-full max-w-md items-center gap-3 rounded-xl border border-line bg-background px-4 py-3">
              <Search
                size={18}
                className="text-muted"
              />

              <input
                type="search"
                value={query}
                onChange={(event) =>
                  setQuery(event.target.value)
                }
                placeholder="Search products..."
                className="w-full bg-transparent text-sm outline-none"
              />
            </label>

            <span className="text-sm text-muted">
              Showing{" "}
              <strong className="text-foreground">
                {filteredProducts.length}
              </strong>{" "}
              of {products.length}
            </span>

          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {filters.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setFilter(item)}
                className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                  filter === item
                    ? "bg-action text-white"
                    : "bg-subtle text-secondary hover:bg-hover"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* PRODUCTS TABLE */}
        <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">

          <div className="flex items-center justify-between border-b border-line p-6">
            <h2 className="text-lg font-extrabold">
              All Products
            </h2>

            <Package
              size={21}
              className="text-brand"
            />
          </div>

          {/* LOADING */}
          {productsLoading ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
              <Loader2
                size={32}
                className="animate-spin text-brand"
              />

              <h3 className="mt-5 text-lg font-bold text-foreground">
                Loading Products...
              </h3>

              <p className="mt-2 text-sm text-muted">
                Fetching products from Neon Database.
              </p>
            </div>
          ) : productsError && products.length === 0 ? (

            /* DATABASE ERROR */
            <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="rounded-2xl bg-danger-soft p-4 text-danger">
                <AlertCircle size={27} />
              </div>

              <h3 className="mt-5 text-lg font-bold">
                Unable to load products
              </h3>

              <button
                type="button"
                onClick={handleRefresh}
                className="mt-5 rounded-xl bg-action px-5 py-3 text-sm font-bold text-white hover:bg-action-hover"
              >
                Try Again
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (

            /* EMPTY STATE */
            <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="rounded-2xl bg-hover p-4 text-brand">
                <Inbox size={27} />
              </div>

              <h3 className="mt-5 text-lg font-bold">
                {products.length
                  ? "No matching products"
                  : "No products added yet"}
              </h3>

              <p className="mt-2 text-sm text-muted">
                {products.length
                  ? "Try another search or filter."
                  : "Click Add Product to create your first product."}
              </p>
            </div>
          ) : (

            /* PRODUCTS TABLE */
            <div className="overflow-x-auto">
              <table className="w-full min-w-[830px] text-left text-sm">

                <thead className="bg-background text-xs uppercase text-muted">
                  <tr>
                    <th className="px-6 py-4">
                      Product
                    </th>

                    <th className="px-6 py-4">
                      Price
                    </th>

                    <th className="px-6 py-4">
                      Stock
                    </th>

                    <th className="px-6 py-4">
                      Active
                    </th>

                    <th className="px-6 py-4">
                      Featured
                    </th>

                    <th className="px-6 py-4 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">
                  {filteredProducts.map((product) => {
                    const isPending =
                      Boolean(
                        pendingIds[String(product.id)]
                      );

                    return (
                      <tr key={product.id}>

                        {/* PRODUCT */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">

                            {product.image ? (
                              <img
                                src={optimizeImage(product.image, 120)}
                                loading="lazy"
                                alt={product.name}
                                className="h-14 w-14 rounded-xl object-cover"
                              />
                            ) : (
                              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-subtle">
                                <Package size={20} />
                              </div>
                            )}

                            <div>
                              <p className="font-bold">
                                {product.name}
                              </p>

                              <p className="mt-1 hidden text-xs text-muted sm:block">
                                {product.slug}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* PRICE */}
                        <td className="px-6 py-4">
                          <p className="font-bold">
                            {formatMoney(product.price)}
                          </p>

                          {Number(product.regularPrice) >
                            Number(product.price) && (
                            <p className="text-xs text-muted line-through">
                              {formatMoney(
                                product.regularPrice
                              )}
                            </p>
                          )}
                        </td>

                        {/* STOCK */}
                        <td
                          className={`px-6 py-4 ${
                            Number(product.stock) <= 5
                              ? "font-bold text-warning"
                              : ""
                          }`}
                        >
                          {product.stock}
                        </td>

                        {/* STATUS */}
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggle(
                                product,
                                "isActive"
                              )
                            }
                            className={`rounded-full px-3 py-1 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              product.isActive
                                ? "bg-success-soft text-success"
                                : "bg-subtle text-muted"
                            }`}
                          >
                            {isPending
                              ? "Saving..."
                              : product.isActive
                              ? "Active"
                              : "Inactive"}
                          </button>
                        </td>

                        {/* FEATURED */}
                        <td className="px-6 py-4">
                          <button
                            type="button"
                            disabled={isPending}
                            aria-label={`Toggle featured for ${product.name}`}
                            onClick={() =>
                              handleToggle(
                                product,
                                "isFeatured"
                              )
                            }
                            className="disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isPending ? (
                              <Loader2
                                size={21}
                                className="animate-spin text-brand"
                              />
                            ) : (
                              <Star
                                size={21}
                                className={
                                  product.isFeatured
                                    ? "fill-amber-400 text-amber-400"
                                    : "text-slate-300"
                                }
                              />
                            )}
                          </button>
                        </td>

                        {/* ACTIONS */}
                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-2">

                            <Link
                              to={`/admin/products/${product.id}/edit`}
                              aria-label={`Edit ${product.name}`}
                              className={`rounded-lg bg-hover p-2 text-brand hover:bg-selected ${
                                isPending
                                  ? "pointer-events-none opacity-40"
                                  : ""
                              }`}
                            >
                              <Pencil size={17} />
                            </Link>

                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() =>
                                handleDelete(product)
                              }
                              className="rounded-lg bg-danger-soft p-2 text-danger transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                              aria-label={`Delete ${product.name}`}
                            >
                              {isPending ? (
                                <Loader2
                                  size={17}
                                  className="animate-spin"
                                />
                              ) : (
                                <Trash2 size={17} />
                              )}
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>
          )}

        </section>
      </div>
    </main>
  );
}
