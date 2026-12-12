
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  Search,
  ShoppingBag,
  RefreshCw,
  AlertCircle,
  Loader2,
  Package,
  Download,
  CalendarDays,
  Wallet,
  Truck,
  Plus,
} from "lucide-react";
import { adminRequest } from "../lib/adminApi";

import { formatMoney, useAdminData } from "../context/AdminDataContext";
import { API_URL } from "../lib/api";
export const orderStatuses = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
];

export const paymentStatuses = [
  "unpaid",
  "paid",
  "refunded",
];

const dateRanges = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "custom", label: "Custom dates" },
];

// "YYYY-MM-DD" of a date in the shop's own time (Bangladesh)
const dhakaDay = (value) =>
  new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

function inDateRange(dateValue, range, from = "", to = "") {
  if (range === "all") return true;
  if (!dateValue) return false;

  if (range === "custom") {
    const day = dhakaDay(dateValue);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }

  const date = new Date(dateValue);
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  if (range !== "today") {
    start.setDate(start.getDate() - (Number(range) - 1));
  }

  return date >= start;
}

// DOWNLOAD ORDERS AS CSV (opens in Excel)
function downloadCsv(rows) {
  const header = [
    "Order ID",
    "Date",
    "Customer",
    "Phone",
    "District",
    "Upazila",
    "Address",
    "Items",
    "Subtotal",
    "Delivery",
    "Discount",
    "Total",
    "Status",
    "Payment",
    "Source",
  ];

  const escape = (value) =>
    `"${String(value ?? "").replaceAll('"', '""')}"`;

  const lines = rows.map((order) =>
    [
      order.id,
      order.createdAt
        ? new Date(order.createdAt).toLocaleString("en-BD")
        : "",
      order.customerName,
      order.phone,
      order.district,
      order.upazila,
      order.address,
      order.quantity,
      order.subtotal,
      order.deliveryCharge,
      order.discount,
      order.total,
      order.status,
      order.paymentStatus,
      order.source,
    ]
      .map(escape)
      .join(",")
  );

  const blob = new Blob(
    ["\uFEFF" + [header.map(escape).join(","), ...lines].join("\n")],
    { type: "text/csv;charset=utf-8" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `si-shop-orders-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export const orderSources = [
  ["website", "Website"],
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["whatsapp", "WhatsApp"],
  ["phone", "Phone"],
  ["other", "Other"],
];

const sourceLabel = Object.fromEntries(orderSources);

export const paymentClass = {
  unpaid: "bg-subtle text-secondary",
  paid: "bg-success-soft text-success",
  refunded: "bg-warning-soft text-warning",
};

export default function Orders() {
  const [orders, setOrders] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [payment, setPayment] = useState("all");
  const [source, setSource] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [productId, setProductId] = useState("all");
  const { products = [] } = useAdminData();

  
// LOAD REAL ORDERS FROM NEON
const fetchOrders = useCallback(
  async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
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

const data = await response.json().catch(() => null);

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load orders"
        );
      }

      const formattedOrders = (
        data.orders || []
      ).map((order) => ({
        id: order.id,

        customerName: order.customer_name || "",
        phone: order.phone || "",
        district: order.district || "",
        upazila: order.upazila || "",
        address: order.address || "",

        subtotal: Number(order.subtotal || 0),

        deliveryCharge: Number(
          order.delivery_charge || 0
        ),

        discount: Number(order.discount || 0),

        source: order.source || "website",

        total: Number(order.total || 0),

        quantity: Number(order.quantity || 0),

        paymentMethod:
          order.payment_method || "cod",

        paymentStatus:
          order.payment_status || "unpaid",

        status: order.status || "pending",

        adminNote: order.admin_note || "",

        stockDeducted: Boolean(
          order.stock_deducted
        ),

        createdAt: order.created_at,
        updatedAt: order.updated_at,
        productIds: order.product_ids || [],
      }));

      setOrders(formattedOrders);
    } catch (error) {
      console.error(
        "Neon Orders Error:",
        error
      );

      setError(
        error.message || "Unable to load orders"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  },
  []
);

  // LOAD ORDERS ON PAGE OPEN
  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // EVERY FILTER EXCEPT STATUS (status buttons count from this list)
  const ordersBeforeStatus = useMemo(() => {
    const searchText = query.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch = [
        order.id,
        order.customerName,
        order.phone,
        order.district,
        order.upazila,
      ].some((value) =>
        String(value || "").toLowerCase().includes(searchText)
      );

      const matchesPayment = payment === "all" || order.paymentStatus === payment;
      const matchesSource = source === "all" || order.source === source;
      const matchesProduct = productId === "all" || order.productIds.includes(productId);

      return (
        matchesSearch &&
        matchesPayment &&
        matchesSource &&
        matchesProduct &&
        inDateRange(order.createdAt, dateRange, dateFrom, dateTo)
      );
    });
  }, [orders, query, payment, source, productId, dateRange, dateFrom, dateTo]);

  // + STATUS
  const filteredOrders = useMemo(
    () => ordersBeforeStatus.filter((order) => status === "all" || order.status === status),
    [ordersBeforeStatus, status]
  );

  // COUNT ORDERS PER STATUS for the chosen date, product, payment ...
  const statusCounts = useMemo(() => {
    const counts = { all: ordersBeforeStatus.length };
    for (const order of ordersBeforeStatus) {
      counts[order.status] = (counts[order.status] || 0) + 1;
    }
    return counts;
  }, [ordersBeforeStatus]);

  // Products that appear in orders (A–Z)
  const productOptions = useMemo(() => {
    const used = new Set(orders.flatMap((order) => order.productIds));
    return products
      .filter((product) => used.has(String(product.id)))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [orders, products]);

  const filteredTotals = useMemo(
    () =>
      filteredOrders.reduce(
        (sum, order) => {
          if (
            !["cancelled", "returned"].includes(
              order.status
            )
          ) {
            sum.value += order.total;
          }

          if (order.paymentStatus === "paid") {
            sum.paid += order.total;
          }

          return sum;
        },
        { value: 0, paid: 0 }
      ),
    [filteredOrders]
  );

  // STATUS STYLE
  const getStatusClass = (value) => {
    switch (value) {
      case "pending":
        return "bg-warning-soft text-warning";

      case "confirmed":
        return "bg-hover text-brand";

      case "processing":
        return "bg-hover text-brand";

      case "shipped":
        return "bg-purple-50 text-purple-700";

      case "delivered":
        return "bg-success-soft text-success";

      case "cancelled":
        return "bg-danger-soft text-danger";

      case "returned":
        return "bg-warning-soft text-warning";

      default:
        return "bg-subtle text-secondary";
    }
  };

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-brand">
              Order Management
            </p>

            <h1 className="mt-2 text-3xl font-extrabold">
              Orders
            </h1>

            <p className="mt-2 text-sm text-muted">
              Review customer details, quantities
              and update order status.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
          {/* MANUAL ORDER (Facebook / phone) */}
          <Link
            to="/admin/orders/new"
            className="inline-flex items-center gap-2 rounded-xl bg-action px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-action-hover"
          >
            <Plus size={17} />
            New Order
          </Link>

          {/* STEADFAST SYNC */}
          <button
            type="button"
            disabled={loading || syncing}
            onClick={async () => {
              setSyncing(true);
              setSyncMessage("");
              setError("");
              try {
                const data = await adminRequest("/api/admin/steadfast/sync", { method: "POST" });
                setSyncMessage(data.message);
                await fetchOrders(true);
              } catch (err) {
                setError(err.message);
              } finally {
                setSyncing(false);
              }
            }}
            title="Get latest delivery status of all booked parcels from Steadfast"
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-hover px-5 py-3 text-sm font-bold text-brand shadow-sm transition hover:bg-selected disabled:opacity-50"
          >
            <Truck size={17} className={syncing ? "animate-pulse" : ""} />
            <span>{syncing ? "Syncing..." : <>Sync<span className="hidden sm:inline"> Steadfast</span></>}</span>
          </button>

          {/* REFRESH */}
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => fetchOrders(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-5 py-3 text-sm font-bold text-secondary shadow-sm transition hover:border-indigo-200 hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={
                loading || refreshing
                  ? "animate-spin"
                  : ""
              }
            />

            <span className="hidden sm:inline">
              {refreshing ? "Refreshing..." : "Refresh Orders"}
            </span>
          </button>
          </div>
        </div>

        {syncMessage && (
          <p className="mt-4 rounded-xl border border-green-200 bg-success-soft p-3 text-sm font-semibold text-success">
            {syncMessage}
          </p>
        )}

        {/* ERROR MESSAGE */}
        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-danger-soft p-4 text-sm text-danger"
          >
            <AlertCircle
              size={19}
              className="mt-0.5 shrink-0"
            />

            <div>
              <p className="font-bold">
                Unable to load orders
              </p>

              <p className="mt-1">
                {error}
              </p>

              <button
                type="button"
                onClick={() => fetchOrders()}
                className="mt-3 font-bold underline"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {/* SEARCH AND FILTERS */}
        <div className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-sm">

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
          <label className="col-span-2 flex items-center gap-3 rounded-xl border border-line bg-background px-4 py-3 sm:min-w-[240px] sm:max-w-md sm:flex-1">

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
              placeholder="Search order, customer, phone or district..."
              className="w-full bg-transparent text-sm outline-none"
            />

          </label>

            <label className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-background px-3 py-3 text-sm">
              <CalendarDays
                size={17}
                className="text-muted"
              />
              <select
                value={dateRange}
                onChange={(event) =>
                  setDateRange(event.target.value)
                }
                className="min-w-0 flex-1 bg-transparent font-semibold text-secondary outline-none"
              >
                {dateRanges.map((item) => (
                  <option
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            {dateRange === "custom" && (
              <div className="col-span-2 grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <input
                  type="date"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(event) => setDateFrom(event.target.value)}
                  aria-label="From date"
                  className="min-w-0 rounded-xl border border-line bg-background px-3 py-2.5 text-sm font-semibold text-secondary outline-none"
                />
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(event) => setDateTo(event.target.value)}
                  aria-label="To date"
                  className="min-w-0 rounded-xl border border-line bg-background px-3 py-2.5 text-sm font-semibold text-secondary outline-none"
                />
              </div>
            )}

            <label className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-background px-3 py-3 text-sm">
              <Wallet
                size={17}
                className="text-muted"
              />
              <select
                value={payment}
                onChange={(event) =>
                  setPayment(event.target.value)
                }
                className="min-w-0 flex-1 bg-transparent font-semibold capitalize text-secondary outline-none"
              >
                <option value="all">All payments</option>
                {paymentStatuses.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <select
              value={source}
              onChange={(event) => setSource(event.target.value)}
              className="min-w-0 rounded-xl border border-line bg-background px-3 py-3 text-sm font-semibold text-secondary outline-none"
            >
              <option value="all">All sources</option>
              {orderSources.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              aria-label="Filter by product"
              className="col-span-2 min-w-0 rounded-xl border border-line bg-background px-3 py-3 text-sm font-semibold text-secondary outline-none sm:col-span-1 sm:max-w-[220px]"
            >
              <option value="all">All products</option>
              {productOptions.map((product) => (
                <option key={product.id} value={String(product.id)}>
                  {product.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={filteredOrders.length === 0}
              onClick={() => downloadCsv(filteredOrders)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-bold text-secondary transition hover:border-indigo-200 hover:text-brand disabled:opacity-50"
            >
              <Download size={17} />
              Export CSV
            </button>

          </div>

          <div className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:mx-0 sm:mt-5 sm:flex-wrap sm:gap-2 sm:overflow-visible sm:px-0 sm:pb-0">
            {["all", ...orderStatuses].map(
              (item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStatus(item)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition sm:px-4 sm:py-2 ${
                    status === item
                      ? "bg-action text-white"
                      : "bg-subtle text-secondary hover:bg-hover"
                  }`}
                >
                  {item}
                  <span className="ml-1.5 opacity-70">
                    {statusCounts[item] || 0}
                  </span>
                </button>
              )
            )}
          </div>
        </div>

        {/* ORDERS TABLE */}
        <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">

          <div className="flex items-center justify-between border-b border-line p-6">

            <h2 className="text-lg font-extrabold">
              All Orders{" "}

              <span className="text-sm font-normal text-muted">
                ({filteredOrders.length})
              </span>
            </h2>

            {!loading && (
              <div className="text-right text-xs font-semibold text-muted">
                <p>
                  Order value:{" "}
                  <span className="text-foreground">
                    {formatMoney(filteredTotals.value)}
                  </span>
                </p>
                <p className="mt-1">
                  Paid:{" "}
                  <span className="text-success">
                    {formatMoney(filteredTotals.paid)}
                  </span>
                </p>
              </div>
            )}
          </div>

          {/* LOADING */}
          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">

              <Loader2
                size={32}
                className="animate-spin text-brand"
              />

              <h3 className="mt-4 font-bold text-foreground">
                Loading Orders...
              </h3>

              <p className="mt-2 text-sm text-muted">
Fetching orders from Neon Database.
              </p>
            </div>
          ) : error && orders.length === 0 ? (

            /* FETCH ERROR */
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">

              <AlertCircle
                size={32}
                className="text-red-400"
              />

              <h3 className="mt-4 font-bold text-foreground">
                Orders could not be loaded
              </h3>

              <p className="mt-2 max-w-md text-sm text-muted">
                Please check your Neon backend connection
                and admin permissions.
              </p>
            </div>
          ) : filteredOrders.length === 0 ? (

            /* EMPTY ORDERS */
            <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">

              <ShoppingBag
                size={32}
                className="text-slate-300"
              />

              <h3 className="mt-4 font-bold">
                No orders to display
              </h3>

              <p className="mt-2 max-w-md text-sm text-muted">
                {orders.length > 0
                  ? "No orders match your search or selected status."
                  : "New customer orders will appear here after checkout."}
              </p>
            </div>
          ) : (

            /* ORDERS TABLE */
            <div className="overflow-x-auto">

              <table className="w-full min-w-[1050px] text-left text-sm">

                <thead className="bg-background text-xs uppercase text-muted">
                  <tr>
                    <th className="p-4">Order</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Phone</th>
                    <th className="p-4">Total</th>

                    {/* NEW QUANTITY COLUMN */}
                    <th className="p-4">Quantity</th>

                    <th className="p-4">Status</th>
                    <th className="p-4">Payment</th>
                    <th className="p-4">Date</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">

                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition hover:bg-hover/70"
                    >

                      {/* ORDER ID */}
                      <td className="p-4 font-bold text-foreground">
                        #{String(order.id).slice(0, 8)}
                      </td>

                      {/* CUSTOMER */}
                      <td className="p-4">
                        <p className="font-semibold text-foreground">
                          {order.customerName || "—"}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {[order.upazila, order.district]
                            .filter(Boolean)
                            .join(", ")}
                          {order.source !== "website" && (
                            <span className="ml-2 rounded bg-hover px-1.5 py-0.5 font-bold text-brand">
                              {sourceLabel[order.source] || order.source}
                            </span>
                          )}
                        </p>
                      </td>

                      {/* PHONE */}
                      <td className="p-4">
                        {order.phone || "—"}
                      </td>

                      {/* TOTAL */}
                      <td className="p-4 font-bold text-foreground">
                        {formatMoney(order.total)}
                      </td>

                      {/* QUANTITY */}
                      <td className="p-4">

                        <span className="inline-flex items-center gap-2 rounded-lg bg-hover px-3 py-2 text-xs font-bold text-brand">

                          <Package size={15} />

                          {order.quantity}{" "}
                          {order.quantity === 1
                            ? "Item"
                            : "Items"}

                        </span>

                      </td>

                      {/* STATUS */}
                      <td className="p-4">

                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold capitalize ${getStatusClass(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </span>

                      </td>

                      {/* PAYMENT */}
                      <td className="p-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold capitalize ${
                            paymentClass[order.paymentStatus] ||
                            paymentClass.unpaid
                          }`}
                        >
                          {order.paymentStatus}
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

                      {/* ACTION */}
                      <td className="p-4">

                        <Link
                          to={`/admin/orders/${order.id}`}
                          className="font-semibold text-brand hover:underline"
                        >
                          View Details
                        </Link>

                      </td>

                    </tr>
                  ))}

                </tbody>
              </table>
            </div>
          )}

        </section>

      </div>
    </main>
  );
}
