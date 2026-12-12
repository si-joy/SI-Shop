
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  Package,
  ShoppingBag,
  Wallet,
  Clock3,
  Store,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  AlertCircle,
} from "lucide-react";

import {
  useAdminData,
  formatMoney,
} from "../context/AdminDataContext";

// NEON BACKEND API
import { API_URL } from "../lib/api";
import BusinessSnapshot from "./BusinessSnapshot";

// ORDER STATUS COLORS
const statusColors = {
  pending: "bg-warning-soft text-warning",
  confirmed: "bg-hover text-brand",
  processing: "bg-hover text-brand",
  shipped: "bg-purple-50 text-purple-700",
  delivered: "bg-success-soft text-success",
  cancelled: "bg-danger-soft text-danger",
  returned: "bg-warning-soft text-warning",
};

export default function Dashboard() {
  const {
    products,
    productsLoading,
    productsError,
    fetchProducts,
  } = useAdminData();

  // REAL NEON DATABASE ORDERS
  const [orders, setOrders] = useState([]);

  const [ordersLoading, setOrdersLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [ordersError, setOrdersError] =
    useState("");

  // LOAD ORDERS FROM NEON BACKEND
  const fetchOrders = useCallback(async () => {
    setOrdersError("");

    const response = await fetch(
      `${API_URL}/api/admin/orders`,
      {
        method: "GET",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      }
    );

    const result = await response
      .json()
      .catch(() => null);

    if (!response.ok || !result?.success) {
      throw new Error(
        result?.message ||
          "Unable to load orders from Neon Database."
      );
    }

    const formattedOrders = (
      result.orders || []
    ).map((order) => ({
      id: order.id,
      customerName:
        order.customer_name || "",
      phone: order.phone || "",
      total: Number(order.total || 0),
      status: order.status || "pending",
      createdAt: order.created_at,
    }));

    setOrders(formattedOrders);
  }, []);

  // FETCH ORDERS ON DASHBOARD OPEN
  useEffect(() => {
    let active = true;

    async function loadDashboardOrders() {
      try {
        await fetchOrders();
      } catch (error) {
        if (!active) return;

        console.error(
          "Dashboard orders error:",
          error
        );

        setOrdersError(
          error.message ||
            "Unable to load dashboard orders."
        );
      } finally {
        if (active) {
          setOrdersLoading(false);
        }
      }
    }

    loadDashboardOrders();

    return () => {
      active = false;
    };
  }, [fetchOrders]);

  // REFRESH ALL DASHBOARD DATA
  const handleRefresh = async () => {
    if (refreshing) return;

    setRefreshing(true);
    setOrdersError("");

    const results = await Promise.allSettled([
      fetchOrders(),
      fetchProducts(),
    ]);

    if (results[0].status === "rejected") {
      setOrdersError(
        results[0].reason?.message ||
          "Unable to refresh orders."
      );
    }

    setRefreshing(false);
  };

  // CALCULATE STATS FROM NEON DATA
  const dashboardStats = useMemo(() => {
    const deliveredOrders = orders.filter(
      (order) =>
        order.status === "delivered"
    );

    const totalSales = deliveredOrders.reduce(
      (total, order) =>
        total + Number(order.total || 0),
      0
    );

    const pendingOrders = orders.filter(
      (order) =>
        order.status === "pending"
    );

    const confirmedOrders = orders.filter(
      (order) =>
        order.status === "confirmed"
    );

    const lowStockProducts = products.filter(
      (product) =>
        product.isActive &&
        Number(product.stock) <=
          Number(product.lowStockThreshold ?? 5)
    );

    return {
      totalSales,
      totalOrders: orders.length,
      totalProducts: products.length,
      pendingOrders: pendingOrders.length,
      confirmedOrders:
        confirmedOrders.length,
      lowStockProducts:
        lowStockProducts.length,
    };
  }, [orders, products]);

  // STATS CARDS
  const stats = [
    {
      title: "Delivered Sales",
      value: formatMoney(
        dashboardStats.totalSales
      ),
      icon: Wallet,
      loading: ordersLoading,
      description: "Delivered order value",
    },
    {
      title: "Total Orders",
      value: dashboardStats.totalOrders,
      icon: ShoppingBag,
      loading: ordersLoading,
      description: "All customer orders",
    },
    {
      title: "Total Products",
      value: dashboardStats.totalProducts,
      icon: Package,
      loading: productsLoading,
      description: "Products in your store",
    },
    {
      title: "Pending Orders",
      value: dashboardStats.pendingOrders,
      icon: Clock3,
      loading: ordersLoading,
      description: "Awaiting confirmation",
    },
    {
      title: "Confirmed Orders",
      value:
        dashboardStats.confirmedOrders,
      icon: CheckCircle2,
      loading: ordersLoading,
      description: "Confirmed customer orders",
    },
    {
      title: "Low Stock Products",
      value:
        dashboardStats.lowStockProducts,
      icon: AlertTriangle,
      loading: productsLoading,
      description: "At or below each product's alert level",
      link: "/admin/inventory",
    },
  ];

  // RECENT ORDERS
  const recentOrders = orders.slice(0, 7);

  const hasError = Boolean(
    ordersError || productsError
  );

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-6xl">

        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>
            <p className="text-sm font-semibold text-brand">
              SI Shop Store Management
            </p>

            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">
              Dashboard Overview
            </h1>

            <p className="mt-2 text-sm text-muted">
              Monitor your products, orders and store performance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">

            {/* STORE LABEL */}
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-secondary">
              <Store
                size={18}
                className="text-brand"
              />
              SI Shop Admin
            </div>

            {/* REFRESH */}
            <button
              type="button"
              disabled={
                refreshing ||
                ordersLoading ||
                productsLoading
              }
              onClick={handleRefresh}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold text-secondary transition hover:border-indigo-200 hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />

              {refreshing
                ? "Refreshing..."
                : "Refresh"}
            </button>

          </div>
        </div>

        {/* DATABASE ERROR */}
        {hasError && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-danger-soft p-4 text-sm text-danger"
          >
            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0"
            />

            <div>
              <p className="font-bold">
                Some dashboard data could not be loaded.
              </p>

              {ordersError && (
                <p className="mt-1">
                  Orders: {ordersError}
                </p>
              )}

              {productsError && (
                <p className="mt-1">
                  Products: {productsError}
                </p>
              )}

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="mt-2 font-bold text-danger underline disabled:opacity-50"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* THIS MONTH / TODAY */}
        <BusinessSnapshot />

        {/* STATS CARDS */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-9 sm:gap-5 xl:grid-cols-3">

          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.title}
                className="min-w-0 rounded-2xl border border-line bg-surface p-3 shadow-sm transition hover:border-indigo-100 hover:shadow-md sm:p-6"
              >

                <div className="flex items-center gap-2 sm:justify-between">

                  <div className="rounded-lg bg-hover p-1.5 text-brand sm:rounded-xl sm:p-3">
                    <Icon size={21} className="h-4 w-4 sm:h-[21px] sm:w-[21px]" />
                  </div>

                  <p className="min-w-0 flex-1 truncate text-xs font-medium text-muted sm:hidden">
                    {stat.title}
                  </p>

                  <ArrowUpRight
                    size={18}
                    className="hidden text-slate-300 sm:block"
                  />

                </div>

                <p className="mt-5 hidden text-sm font-medium text-muted sm:block">
                  {stat.title}
                </p>

                {stat.loading ? (
                  <div className="mt-3 flex items-center gap-2 text-brand">
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />

                    <span className="text-sm">
                      Loading...
                    </span>
                  </div>
                ) : (
                  <p className="mt-1.5 break-words text-lg font-extrabold text-foreground sm:mt-2 sm:text-3xl">
                    {stat.value}
                  </p>
                )}

                <p className="mt-2 hidden text-xs text-muted sm:block">
                  {stat.description}
                </p>

                {stat.link && (
                  <Link
                    to={stat.link}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline sm:mt-3"
                  >
                    View inventory
                    <ArrowUpRight size={13} />
                  </Link>
                )}

              </div>
            );
          })}

        </div>

        {/* QUICK ACTIONS */}
        <div className="mt-8 flex flex-wrap gap-3">

          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-2 rounded-xl bg-action px-5 py-3 text-sm font-bold text-white transition hover:bg-action-hover"
          >
            <ShoppingBag size={17} />
            Manage Orders
          </Link>

          <Link
            to="/admin/products"
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-5 py-3 text-sm font-bold text-secondary transition hover:border-indigo-200 hover:text-brand"
          >
            <Package size={17} />
            Manage Products
          </Link>

        </div>

        {/* RECENT ORDERS */}
        <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">

          <div className="flex items-center justify-between border-b border-line p-6">

            <div>
              <h2 className="text-lg font-extrabold text-foreground">
                Recent Orders
              </h2>

              <p className="mt-1 text-sm text-muted">
                Your latest customer orders from Neon Database.
              </p>
            </div>

            <Link
              to="/admin/orders"
              className="text-sm font-semibold text-brand hover:underline"
            >
              View All
            </Link>

          </div>

          {/* LOADING */}
          {ordersLoading ? (
            <div className="flex min-h-48 flex-col items-center justify-center p-10 text-center">

              <Loader2
                size={30}
                className="animate-spin text-brand"
              />

              <p className="mt-4 text-sm font-semibold text-muted">
                Loading recent orders...
              </p>
            </div>
          ) : ordersError && orders.length === 0 ? (
            <div className="flex min-h-48 flex-col items-center justify-center p-10 text-center">

              <AlertCircle
                size={30}
                className="text-red-400"
              />

              <p className="mt-4 text-sm font-semibold text-secondary">
                Unable to load recent orders.
              </p>
            </div>
          ) : recentOrders.length === 0 ? (

            /* EMPTY STATE */
            <div className="flex min-h-48 flex-col items-center justify-center p-10 text-center">

              <ShoppingBag
                size={32}
                className="text-slate-300"
              />

              <p className="mt-4 font-semibold text-foreground">
                No orders yet
              </p>

              <p className="mt-2 text-sm text-muted">
                New customer orders will appear here.
              </p>

            </div>
          ) : (

            /* RECENT ORDERS TABLE */
            <div className="overflow-x-auto">

              <table className="w-full min-w-[650px] text-left text-sm">

                <thead className="bg-background text-xs uppercase text-muted">

                  <tr>
                    <th className="p-4">
                      Order ID
                    </th>

                    <th className="p-4">
                      Customer
                    </th>

                    <th className="p-4">
                      Total
                    </th>

                    <th className="p-4">
                      Status
                    </th>

                    <th className="p-4">
                      Date
                    </th>
                  </tr>

                </thead>

                <tbody className="divide-y divide-line">

                  {recentOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition hover:bg-hover/70"
                    >

                      {/* ORDER ID */}
                      <td className="p-4">

                        <Link
                          to={`/admin/orders/${order.id}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          #{String(order.id).slice(0, 8)}
                        </Link>

                      </td>

                      {/* CUSTOMER */}
                      <td className="p-4 font-medium text-foreground">
                        {order.customerName || "—"}
                      </td>

                      {/* TOTAL */}
                      <td className="p-4 font-bold text-foreground">
                        {formatMoney(order.total)}
                      </td>

                      {/* STATUS */}
                      <td className="p-4">

                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold capitalize ${
                            statusColors[order.status] ||
                            "bg-subtle text-secondary"
                          }`}
                        >
                          {order.status}
                        </span>

                      </td>

                      {/* DATE */}
                      <td className="p-4 text-secondary">
                        {order.createdAt
                          ? new Date(
                              order.createdAt
                            ).toLocaleDateString(
                              "en-BD",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              }
                            )
                          : "—"}
                      </td>

                    </tr>
                  ))}

                </tbody>
              </table>

            </div>
          )}
        </section>

        {/* FOOTER NOTE */}
        <p className="mt-5 text-xs text-muted">
          Dashboard data is loaded from your Neon Database.
          Delivered Sales represents delivered order
          values, not necessarily received payments.
        </p>

      </div>
    </main>
  );
}
