
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link, useParams } from "react-router-dom";

import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Plus,
  Minus,
  PackageCheck,
  Truck,
  Package,
  ShieldAlert,
  ExternalLink,
  LockKeyhole,
} from "lucide-react";

import {
  formatMoney,
} from "../context/AdminDataContext";

import { orderStatuses } from "./Orders";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "http://localhost:3001";

const courierColors = {
  not_booked: "bg-slate-100 text-slate-700",
  booking: "bg-indigo-100 text-indigo-700",
  booked: "bg-green-100 text-green-700",
  needs_review: "bg-amber-100 text-amber-800",
};

function readableStatus(value) {
  return String(value || "Not available")
    .replaceAll("_", " ");
}

async function adminRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      "Cannot connect to SI Shop Backend."
    );
  }

  const data = await response
    .json()
    .catch(() => null);

  if (!response.ok || !data?.success) {
    throw new Error(
      data?.message ||
        `Request failed (${response.status})`
    );
  }

  return data;
}

function mapOrder(row) {
  return {
    id: row.id,
    customerName: row.customer_name || "",
    phone: row.phone || "",
    district: row.district || "",
    upazila: row.upazila || "",
    address: row.address || "",
    subtotal: Number(row.subtotal || 0),
    deliveryCharge: Number(row.delivery_charge || 0),
    total: Number(row.total || 0),
    paymentMethod: row.payment_method || "cod",
    paymentStatus: row.payment_status || "unpaid",
    status: row.status || "pending",
    adminNote: row.admin_note || "",
    stockDeducted: Boolean(row.stock_deducted),
    createdAt: row.created_at,
    courierName: row.courier_name || "",
    courierInvoice: row.courier_invoice || "",
    bookingStatus:
      row.courier_booking_status || "not_booked",
    consignmentId: row.steadfast_consignment_id,
    trackingCode: row.steadfast_tracking_code || "",
    deliveryStatus: row.courier_delivery_status || "",
    returnStatus: row.courier_return_status || "",
    courierBookedAt: row.courier_booked_at,
    courierLastChecked:
      row.courier_last_checked_at,
    courierError: row.courier_error || "",
  };
}

export default function OrderDetails() {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [orderItems, setOrderItems] = useState([]);

  const [status, setStatus] = useState("pending");
  const [note, setNote] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [savedQuantities, setSavedQuantities] =
    useState({});

  // FETCH ORDER FROM NEON
  const fetchOrder = useCallback(async () => {
    setLoading(true);

    try {
      const data = await adminRequest(
        `/api/admin/orders/${encodeURIComponent(id)}`
      );

      const mappedOrder = mapOrder(data.order);

      const mappedItems = (
        data.items || []
      ).map((item) => ({
        id: item.id,
        productId: item.product_id,
        name: item.product_name || "",
        slug: item.product_slug || "",
        price: Number(item.price || 0),
        quantity: Number(item.quantity || 1),
      }));

      setOrder(mappedOrder);
      setOrderItems(mappedItems);

      setStatus(mappedOrder.status);
      setNote(mappedOrder.adminNote);

      setSavedQuantities(
        Object.fromEntries(
          mappedItems.map((item) => [
            item.id,
            item.quantity,
          ])
        )
      );

      return mappedOrder;
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;

    fetchOrder().catch((err) => {
      if (!active) return;

      setOrder(null);
      setOrderItems([]);
      setError(
        err.message || "Unable to load order."
      );
    });

    return () => {
      active = false;
    };
  }, [fetchOrder]);

  const isBusy = loading || saving;

  const courierLocked =
    Boolean(order) &&
    (
      order.bookingStatus !== "not_booked" ||
      Boolean(order.consignmentId)
    );

  const canEditQuantity =
    Boolean(order) &&
    !isBusy &&
    !courierLocked &&
    ["pending", "confirmed"].includes(
      order.status
    );

  // QUANTITY CHANGES
  const changeQuantity = (itemId, value) => {
    if (!canEditQuantity) return;

    const quantity = Number(value);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      return;
    }

    setOrderItems((previous) =>
      previous.map((item) =>
        item.id === itemId
          ? { ...item, quantity }
          : item
      )
    );

    setSuccess("");
  };

  const newSubtotal = useMemo(
    () =>
      orderItems.reduce(
        (total, item) =>
          total +
          Number(item.price) *
            Number(item.quantity),
        0
      ),
    [orderItems]
  );

  const newTotal =
    newSubtotal +
    Number(order?.deliveryCharge || 0);

  const quantityChanged = orderItems.some(
    (item) =>
      savedQuantities[item.id] !==
      item.quantity
  );

  const hasChanges = Boolean(
    order &&
    (
      status !== order.status ||
      note !== order.adminNote ||
      quantityChanged
    )
  );

  const statusOptions = useMemo(() => {
    if (!order) return orderStatuses;

    if (courierLocked) {
      return [order.status];
    }

    if (order.status === "pending") {
      return [
        "pending",
        "confirmed",
        "cancelled",
      ];
    }

    if (order.status === "confirmed") {
      return [
        "confirmed",
        "cancelled",
      ];
    }

    return [order.status];
  }, [order, courierLocked]);

  // REFRESH ORDER
  const handleRefresh = async () => {
    if (isBusy || hasChanges) return;

    setError("");
    setSuccess("");

    try {
      await fetchOrder();
    } catch (err) {
      setError(
        err.message ||
        "Unable to refresh order."
      );
    }
  };

  // SAVE ORDER TO NEON
  const handleSave = async () => {
    if (!order || isBusy || !hasChanges) {
      return;
    }

    setError("");
    setSuccess("");

    if (!statusOptions.includes(status)) {
      setError("Invalid order status.");
      return;
    }

    if (orderItems.length === 0) {
      setError("This order has no products.");
      return;
    }

    if (
      courierLocked &&
      (
        status !== order.status ||
        quantityChanged
      )
    ) {
      setError(
        "Courier booking has started. Only admin notes can be changed."
      );
      return;
    }

    // CONFIRMATION REQUIRES CUSTOMER VERIFICATION
    if (
      status === "confirmed" &&
      order.status === "pending"
    ) {
      const accepted = window.confirm(
        "Have you called the customer and verified this order?\n\nConfirming will deduct stock in Neon Database.\n\nSteadfast booking is not connected yet."
      );

      if (!accepted) return;
    }

    // CANCELLATION WARNING
    if (
      status === "cancelled" &&
      order.status !== "cancelled"
    ) {
      const accepted = window.confirm(
        "Cancel this order?\n\nIf stock was previously deducted, it will be restored."
      );

      if (!accepted) return;
    }

    setSaving(true);

    try {
      const data = await adminRequest(
        `/api/admin/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PUT",
          body: JSON.stringify({
            status,
            adminNote: note,
            items: orderItems.map((item) => ({
              item_id: item.id,
              quantity: Number(item.quantity),
            })),
          }),
        }
      );

      setSuccess(
        data.message ||
          "Order updated successfully."
      );
    } catch (err) {
      console.error(
        "Neon order save failed:",
        err
      );

      setError(
        err.message ||
          "Unable to save order."
      );
    } finally {
      try {
        await fetchOrder();
      } catch (refreshError) {
        setError(
          "Please refresh and verify the latest order information."
        );
      }

      setSaving(false);
    }
  };

  // LOADING
  if (loading && !order) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center p-10">
        <div className="text-center">
          <Loader2
            size={35}
            className="mx-auto animate-spin text-indigo-600"
          />

          <p className="mt-4 font-semibold text-slate-600">
            Loading Order Details...
          </p>
        </div>
      </main>
    );
  }

  // NOT FOUND
  if (!order) {
    return (
      <main className="p-10">
        <h1 className="text-2xl font-bold">
          Order Not Found
        </h1>

        {error && (
          <p className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <Link
          to="/admin/orders"
          className="mt-4 inline-block text-indigo-600"
        >
          Back to Orders
        </Link>
      </main>
    );
  }

  const customerFields = [
    ["Name", order.customerName],
    ["Phone", order.phone],
    ["District", order.district],
    ["Upazila / Thana", order.upazila],
    ["Address", order.address],
    ["Payment Method", order.paymentMethod],
    ["Payment Status", order.paymentStatus],
  ];

  return (
    <main className="p-5 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-4xl">

        {/* BACK */}
        <Link
          to="/admin/orders"
          className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600"
        >
          <ArrowLeft size={17} />
          Back to Orders
        </Link>

        {/* HEADER */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900">
              Order #{String(order.id).slice(0, 8)}
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              {order.createdAt
                ? new Date(
                    order.createdAt
                  ).toLocaleString("en-BD")
                : "—"}
            </p>
          </div>

          <button
            type="button"
            disabled={isBusy || hasChanges}
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        {/* SUCCESS */}
        {success && (
          <div
            role="status"
            className="mt-6 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-700"
          >
            <CheckCircle2
              size={19}
              className="mt-0.5 shrink-0"
            />
            <p>{success}</p>
          </div>
        )}

        {/* ERROR */}
        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
          >
            <AlertCircle
              size={19}
              className="mt-0.5 shrink-0"
            />
            <p>{error}</p>
          </div>
        )}

        {/* INVENTORY STATUS */}
        <div className="mt-6 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
          <div className="flex items-center gap-3">
            <PackageCheck
              size={20}
              className="text-indigo-600"
            />

            <div>
              <p className="text-sm font-bold text-slate-900">
                Inventory Status
              </p>

              <p className="mt-1 text-xs text-slate-600">
                {order.stockDeducted
                  ? "Stock has been deducted for this order."
                  : "Stock has not been deducted yet."}
              </p>
            </div>
          </div>
        </div>

        {/* STEADFAST INFORMATION */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                <Truck size={22} />
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Steadfast Courier
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Parcel booking and tracking
                </p>
              </div>
            </div>

            <span
              className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize ${
                courierColors[order.bookingStatus] ||
                "bg-slate-100 text-slate-700"
              }`}
            >
              {readableStatus(
                order.bookingStatus
              )}
            </span>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {[
              [
                "Courier Invoice",
                order.courierInvoice || "Not booked",
              ],
              [
                "Consignment ID",
                order.consignmentId || "—",
              ],
              [
                "Tracking Code",
                order.trackingCode || "—",
              ],
              [
                "Delivery Status",
                readableStatus(order.deliveryStatus),
              ],
              [
                "Return Status",
                readableStatus(order.returnStatus),
              ],
              [
                "Parcel Created At",
                order.courierBookedAt
                  ? new Date(
                      order.courierBookedAt
                    ).toLocaleString("en-BD")
                  : "—",
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs text-slate-500">
                  {label}
                </p>

                <p className="mt-1 break-all text-sm font-bold text-slate-900">
                  {value}
                </p>
              </div>
            ))}
          </div>

          {order.courierError && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <ShieldAlert
                size={19}
                className="mt-0.5 shrink-0 text-amber-600"
              />

              <div>
                <p className="text-sm font-bold text-amber-800">
                  Courier Booking Requires Attention
                </p>

                <p className="mt-1 break-words text-xs leading-5 text-amber-700">
                  {order.courierError}
                </p>
              </div>
            </div>
          )}

          {courierLocked && (
            <div className="mt-5 flex items-start gap-2 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              <LockKeyhole size={16} />
              <p>
                Courier booking has started.
                Order quantity and status changes
                are locked.
              </p>
            </div>
          )}

          {!courierLocked &&
            order.status === "confirmed" && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                Order confirmed. Automatic Steadfast
                booking is not connected yet.
              </div>
            )}

          <div className="mt-5">
            <a
              href="https://portal.packzy.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 hover:underline"
            >
              Open Steadfast Merchant Portal
              <ExternalLink size={14} />
            </a>
          </div>
        </section>

        {/* CUSTOMER AND MANAGEMENT */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-extrabold">
              Customer Information
            </h2>

            <dl className="mt-5 space-y-3 text-sm">
              {customerFields.map(
                ([label, value]) => (
                  <div key={label}>
                    <dt className="text-slate-500">
                      {label}
                    </dt>

                    <dd className="mt-1 break-words font-semibold text-slate-900">
                      {value || "—"}
                    </dd>
                  </div>
                )
              )}
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-extrabold">
              Order Management
            </h2>

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Order Status

              <select
                value={status}
                disabled={
                  isBusy || courierLocked ||
                  statusOptions.length === 1
                }
                onChange={(event) => {
                  setStatus(event.target.value);
                  setSuccess("");
                }}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 capitalize outline-none focus:border-indigo-500 disabled:opacity-50"
              >
                {statusOptions.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <p className="mt-3 text-xs leading-5 text-slate-500">
              Pending orders do not deduct stock.
              Confirmed orders deduct stock once.
              Cancelling an unbooked confirmed order
              restores the deducted stock.
            </p>

            {!courierLocked &&
              status === "confirmed" &&
              order.status === "pending" && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs leading-5 text-indigo-700">
                  <Truck
                    size={17}
                    className="mt-0.5 shrink-0"
                  />

                  <p>
                    Saving this confirmation will
                    deduct stock. Steadfast automatic
                    booking will be connected next.
                  </p>
                </div>
              )}

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Admin Note

              <textarea
                rows={5}
                maxLength={2000}
                value={note}
                disabled={isBusy}
                onChange={(event) => {
                  setNote(event.target.value);
                  setSuccess("");
                }}
                placeholder="Customer phone confirmation details..."
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-500 disabled:opacity-50"
              />
            </label>
          </section>
        </div>

        {/* ORDER ITEMS */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-extrabold text-slate-900">
            Order Items
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {canEditQuantity
              ? "Edit quantities after confirming with the customer by phone."
              : "Quantity editing is unavailable for this order."}
          </p>

          <div className="mt-5 space-y-4">
            {orderItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900">
                    {item.name}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {formatMoney(item.price)} each
                  </p>
                </div>

                <div className="flex items-center overflow-hidden rounded-xl border border-slate-200">
                  <button
                    type="button"
                    disabled={
                      !canEditQuantity ||
                      item.quantity <= 1
                    }
                    onClick={() =>
                      changeQuantity(
                        item.id,
                        item.quantity - 1
                      )
                    }
                    className="flex h-10 w-10 items-center justify-center hover:bg-slate-100 disabled:opacity-30"
                  >
                    <Minus size={16} />
                  </button>

                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    disabled={!canEditQuantity}
                    value={item.quantity}
                    onChange={(event) =>
                      changeQuantity(
                        item.id,
                        event.target.value
                      )
                    }
                    aria-label={`Quantity of ${item.name}`}
                    className="h-10 w-16 border-x border-slate-200 text-center text-sm font-bold outline-none disabled:bg-slate-50"
                  />

                  <button
                    type="button"
                    disabled={
                      !canEditQuantity ||
                      item.quantity >= 100
                    }
                    onClick={() =>
                      changeQuantity(
                        item.id,
                        item.quantity + 1
                      )
                    }
                    className="flex h-10 w-10 items-center justify-center hover:bg-slate-100 disabled:opacity-30"
                  >
                    <Plus size={16} />
                  </button>
                </div>

                <strong className="min-w-24 text-right text-sm text-slate-900">
                  {formatMoney(
                    item.price * item.quantity
                  )}
                </strong>
              </div>
            ))}
          </div>
        </section>

        {/* TOTALS */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-extrabold text-slate-900">
            Order Totals
          </h2>

          <div className="mt-5 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500">
                Subtotal
              </span>
              <strong>
                {formatMoney(newSubtotal)}
              </strong>
            </div>

            <div className="flex justify-between text-sm">
              <span className="text-slate-500">
                Delivery Charge
              </span>
              <strong>
                {formatMoney(
                  order.deliveryCharge
                )}
              </strong>
            </div>

            <div className="flex justify-between border-t border-slate-200 pt-4">
              <span className="text-lg font-extrabold">
                Grand Total
              </span>
              <strong className="text-xl font-extrabold text-indigo-600">
                {formatMoney(newTotal)}
              </strong>
            </div>
          </div>
        </section>

        {/* SAVE BUTTON */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            {hasChanges
              ? "You have unsaved order changes."
              : "Order details are up to date."}
          </p>

          <button
            type="button"
            onClick={handleSave}
            disabled={isBusy || !hasChanges}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2
                  size={18}
                  className="animate-spin"
                />
                Saving...
              </>
            ) : (
              <>
                {status === "confirmed" &&
                order.status === "pending" ? (
                  <PackageCheck size={18} />
                ) : (
                  <Save size={18} />
                )}

                {status === "confirmed" &&
                order.status === "pending"
                  ? "Confirm Order & Deduct Stock"
                  : "Save Order Changes"}
              </>
            )}
          </button>
        </div>

        <div className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-400">
          <Package
            size={15}
            className="mt-0.5 shrink-0"
          />
          <p>
            All order and stock changes are saved
            in Neon Database. Steadfast automatic
            booking and delivery synchronization
            will be connected separately.
          </p>
        </div>
      </div>
    </main>
  );
}
