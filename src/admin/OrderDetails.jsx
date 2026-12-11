
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link, useNavigate, useParams } from "react-router-dom";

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
  Printer,
  Phone,
  MessageCircle,
  Pencil,
  History,
  Heart,
  Trash2,
} from "lucide-react";

import {
  formatMoney,
} from "../context/AdminDataContext";

import {
  orderStatuses,
  paymentStatuses,
} from "./Orders";
import { CustomerBadge } from "./Customers";
import { Modal } from "./ui";
import { ChooseSelfDelivery, RedirectParcel, SelfDeliveryCard } from "./DeliveryOptions";

import { API_URL } from "../lib/api";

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
    discount: Number(row.discount || 0),
    source: row.source || "website",
    courierCost:
      row.courier_cost === null || row.courier_cost === undefined
        ? ""
        : String(Number(row.courier_cost)),
    returnCollected: Number(row.return_collected || 0),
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
    deliveryMethod: row.delivery_method || "courier",
    redirectedFrom: row.redirected_from || null,
    redirectedTo: row.redirected_to || null,
  };
}

// FALLBACK STATUS FLOW (backend is the final authority)
const statusFlow = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

const customerEditableStatuses = [
  "pending",
  "confirmed",
  "processing",
];

function customerFromOrder(order) {
  return {
    customerName: order.customerName,
    phone: order.phone,
    district: order.district,
    upazila: order.upazila,
    address: order.address,
  };
}

function formatDateTime(value) {
  return value
    ? new Date(value).toLocaleString("en-BD", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
}

export default function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);

  // DELETE ORDER (test orders, mistakes)
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [parcelRemoved, setParcelRemoved] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      await adminRequest(
        `/api/admin/orders/${encodeURIComponent(id)}${parcelRemoved ? "?parcelRemoved=1" : ""}`,
        { method: "DELETE" }
      );
      navigate("/admin/orders", { replace: true });
    } catch (err) {
      setDeleteError(err.message || "Could not delete the order.");
      setDeleting(false);
    }
  };

  const hasParcel = Boolean(order?.consignmentId);
  const [orderItems, setOrderItems] = useState([]);

  const [status, setStatus] = useState("pending");
  const [note, setNote] = useState("");
  const [paymentStatus, setPaymentStatus] =
    useState("unpaid");
  const [discount, setDiscount] = useState("0");
  const [courierCost, setCourierCost] = useState("");
  const [returnCollected, setReturnCollected] = useState("0");
  const [courierRates, setCourierRates] = useState(null);
  const [customerHistory, setCustomerHistory] = useState(null);

  const [history, setHistory] = useState([]);
  const [allowedStatuses, setAllowedStatuses] =
    useState(null);

  const [editingCustomer, setEditingCustomer] =
    useState(false);
  const [customer, setCustomer] = useState(null);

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
      setPaymentStatus(mappedOrder.paymentStatus);
      setDiscount(String(mappedOrder.discount));
      setCourierCost(mappedOrder.courierCost);
      setReturnCollected(String(mappedOrder.returnCollected));
      setCustomer(customerFromOrder(mappedOrder));
      setEditingCustomer(false);
      setHistory(data.history || []);
      setAllowedStatuses(
        Array.isArray(data.allowedStatuses)
          ? data.allowedStatuses
          : null
      );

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

  // A failed booking made no parcel, so the order stays editable
  const courierLocked =
    Boolean(order) &&
    (
      !["not_booked", "booking_failed"].includes(order.bookingStatus) ||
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

  const discountValue = Math.max(
    0,
    Number(discount || 0)
  );

  const discountChanged =
    Boolean(order) &&
    discountValue !== Number(order.discount || 0);

  const newTotal =
    newSubtotal +
    Number(order?.deliveryCharge || 0) -
    discountValue;

  const quantityChanged = orderItems.some(
    (item) =>
      savedQuantities[item.id] !==
      item.quantity
  );

  const customerChanged = Boolean(
    order &&
    customer &&
    Object.entries(customerFromOrder(order)).some(
      ([key, value]) =>
        String(customer[key] ?? "").trim() !==
        String(value ?? "")
    )
  );

  const canEditCustomer =
    Boolean(order) &&
    !courierLocked &&
    customerEditableStatuses.includes(order.status);

  // THIS CUSTOMER'S PREVIOUS ORDERS
  useEffect(() => {
    if (!order?.phone) return;

    adminRequest(`/api/admin/customers/${order.phone}`)
      .then((data) => setCustomerHistory(data.customer))
      .catch(() => setCustomerHistory(null));
  }, [order?.phone]);

  // DEFAULT COURIER RATES (for the placeholder)
  useEffect(() => {
    adminRequest("/api/admin/settings/courier-costs")
      .then((data) => setCourierRates(data.settings))
      .catch(() => {});
  }, []);

  const defaultCourierCost =
    order && courierRates
      ? ["dhaka", "ঢাকা"].includes(
          String(order.district).trim().toLowerCase()
        )
        ? courierRates.insideDhaka
        : courierRates.outsideDhaka
      : null;

  const accountingChanged =
    Boolean(order) &&
    (String(courierCost) !== String(order.courierCost) ||
      Number(returnCollected || 0) !==
        Number(order.returnCollected || 0));

  const hasChanges = Boolean(
    order &&
    (
      status !== order.status ||
      note !== order.adminNote ||
      paymentStatus !== order.paymentStatus ||
      discountChanged ||
      accountingChanged ||
      customerChanged ||
      quantityChanged
    )
  );

  const statusOptions = useMemo(() => {
    if (!order) return orderStatuses;

    const next = (
      allowedStatuses ??
      statusFlow[order.status] ??
      []
    ).filter(
      (item) =>
        !courierLocked ||
        ["shipped", "delivered", "returned"].includes(item)
    );

    return [order.status, ...next];
  }, [order, courierLocked, allowedStatuses]);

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

  // STEADFAST PARCEL BOOKING
  const handleSteadfastBooking = async () => {
    if (!order || isBusy || hasChanges) return;

    if (
      !["confirmed", "processing"].includes(order.status) ||
      !["not_booked", "booking_failed"].includes(order.bookingStatus) ||
      order.consignmentId
    ) {
      setError("This order is not eligible for booking.");
      return;
    }

    const accepted = window.confirm(
      "Create a REAL Steadfast parcel for this order?\n\nCustomer: " +
        order.customerName +
        "\nPhone: " +
        order.phone +
        "\n\nThis will create a courier consignment."
    );

    if (!accepted) return;

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const data = await adminRequest(
        `/api/admin/steadfast/orders/${encodeURIComponent(order.id)}/book`,
        { method: "POST" }
      );

      await fetchOrder();

      setSuccess(
        data.message ||
        `Parcel booked successfully. Tracking: ${data.trackingCode || "Saved"}`
      );
    } catch (err) {
      setError(
        err.message || "Steadfast booking failed."
      );

      await fetchOrder().catch(() => {});
    } finally {
      setSaving(false);
    }
  };

  // GET LATEST STATUS FROM STEADFAST
  const handleSteadfastSync = async () => {
    if (!order || isBusy) return;

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const data = await adminRequest(
        `/api/admin/steadfast/orders/${encodeURIComponent(order.id)}/sync`,
        { method: "POST" }
      );

      await fetchOrder();
      setSuccess(data.message);
    } catch (err) {
      setError(err.message || "Steadfast sync failed.");
    } finally {
      setSaving(false);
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

    if (newTotal < 0) {
      setError("Discount cannot be more than the order total.");
      return;
    }

    if (courierLocked && quantityChanged) {
      setError(
        "Courier booking has started. Quantity cannot be changed."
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
      ["cancelled", "returned"].includes(status) &&
      order.status !== status
    ) {
      const accepted = window.confirm(
        `Mark this order as ${status}?\n\nIf stock was deducted, it will be restored. This cannot be undone.`
      );

      if (!accepted) return;
    }

    if (
      status === "delivered" &&
      order.status !== "delivered"
    ) {
      const accepted = window.confirm(
        "Mark this order as delivered?\n\nCash on delivery payment will be marked as paid."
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
            paymentStatus,
            discount: discountValue,
            courierCost:
              courierCost === "" ? null : Number(courierCost),
            returnCollected:
              status === "returned"
                ? Number(returnCollected || 0)
                : 0,
            ...(customerChanged
              ? { customer }
              : {}),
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
    ["Order Source", order.source || "website"],
    ["Payment Method", order.paymentMethod],
  ];

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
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

          <div className="flex flex-wrap gap-2">
          <a
            href={`tel:${order.phone}`}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 hover:text-indigo-600"
          >
            <Phone size={17} />
            Call
          </a>

          <a
            href={`https://wa.me/88${order.phone}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 hover:text-green-600"
          >
            <MessageCircle size={17} />
            WhatsApp
          </a>

          <Link
            to={`/admin/orders/${order.id}/invoice`}
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 hover:text-indigo-600"
          >
            <Printer size={17} />
            Invoice
          </Link>

          <Link
            to={`/admin/cards?ids=${order.id}`}
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 hover:text-pink-600"
          >
            <Heart size={17} />
            Thank You Card
          </Link>

          <button
            type="button"
            disabled={isBusy || hasChanges}
            onClick={handleRefresh}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 disabled:opacity-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setDeleteError("");
              setParcelRemoved(false);
              setDeleteOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 size={17} />
            Delete
          </button>
          </div>
        </div>

        {deleteOpen && (
          <Modal
            title="Delete this order?"
            onClose={() => !deleting && setDeleteOpen(false)}
          >
            <p className="text-sm leading-6 text-slate-600">
              Order <strong>#{String(order.id).slice(0, 8).toUpperCase()}</strong> of{" "}
              <strong>{order.customerName}</strong> will be removed permanently.
              It will no longer count in sales, profit, customers or reports.
              {order.stockDeducted
                ? " Its products will be put back into stock."
                : ""}
            </p>
            <p className="mt-2 text-sm font-semibold text-red-600">
              This cannot be undone. Use it for test orders or mistakes. For a
              real order the customer cancelled, set the status to Cancelled instead.
            </p>

            {hasParcel && (
              <label className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <input
                  type="checkbox"
                  checked={parcelRemoved}
                  onChange={(event) => setParcelRemoved(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-red-600"
                />
                <span>
                  This order was sent to Steadfast. I have already cancelled or
                  deleted its parcel in Steadfast.
                </span>
              </label>
            )}

            {deleteError && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
                {deleteError}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteOpen(false)}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 disabled:opacity-50"
              >
                Keep order
              </button>
              <button
                type="button"
                disabled={deleting || (hasParcel && !parcelRemoved)}
                onClick={handleDelete}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                Delete order
              </button>
            </div>
          </Modal>
        )}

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

        {/* PARCEL MOVED BETWEEN CUSTOMERS */}
        {order.redirectedFrom && (
          <Link
            to={`/admin/orders/${order.redirectedFrom}`}
            className="mt-6 block rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
          >
            This parcel was refused by another customer and sent here.{" "}
            <b className="underline">Open order #{String(order.redirectedFrom).slice(0, 8).toUpperCase()}</b>
          </Link>
        )}
        {order.redirectedTo && (
          <Link
            to={`/admin/orders/${order.redirectedTo}`}
            className="mt-6 block rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
          >
            The customer refused this parcel. It was sent to a new customer:{" "}
            <b className="underline">Open order #{String(order.redirectedTo).slice(0, 8).toUpperCase()}</b>
          </Link>
        )}

        {order.deliveryMethod === "self" ? (
          <SelfDeliveryCard
            order={order}
            disabled={isBusy || hasChanges}
            onChanged={(message) => {
              setSuccess(message);
              fetchOrder();
            }}
          />
        ) : (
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

          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 sm:mt-5 sm:gap-4">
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
                order.trackingCode ? (
                  <a
                    href={`https://steadfast.com.bd/t/${order.trackingCode}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-600 hover:underline"
                  >
                    {order.trackingCode}
                  </a>
                ) : (
                  "—"
                ),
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
                Booked in Steadfast. Delivered,
                partial and returned parcels update this
                order automatically (webhook or Sync).
                You can still set Delivered / Returned
                by hand if needed.
              </p>
            </div>
          )}

          {order.consignmentId && (
            <button
              type="button"
              onClick={handleSteadfastSync}
              disabled={isBusy || hasChanges}
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-bold text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
            >
              <RefreshCw size={16} />
              Sync status from Steadfast
            </button>
          )}

         
{["confirmed", "processing"].includes(order.status) &&
 ["not_booked", "booking_failed"].includes(order.bookingStatus) &&
 !order.consignmentId && (
  <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-bold text-indigo-900">
          Ready for Steadfast Booking
        </p>
        <p className="mt-1 text-xs text-indigo-700">
          Creates the parcel with the final total (after discount) as COD. The order moves to Shipped.
        </p>
      </div>

      <button
        type="button"
        onClick={handleSteadfastBooking}
        disabled={isBusy || hasChanges}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        <Truck size={17} />
        Book Steadfast Parcel
      </button>
    </div>
  </div>
)}


          {["pending", "confirmed", "processing"].includes(order.status) &&
            ["not_booked", "booking_failed"].includes(order.bookingStatus) &&
            !order.consignmentId && (
              <ChooseSelfDelivery
                order={order}
                disabled={isBusy || hasChanges}
                onChanged={(message) => {
                  setSuccess(message);
                  fetchOrder();
                }}
              />
            )}

          {order.consignmentId && order.status === "shipped" && !order.redirectedTo && (
            <RedirectParcel
              order={order}
              courierRates={courierRates}
              disabled={isBusy || hasChanges}
            />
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
        )}

        {/* CUSTOMER AND MANAGEMENT */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold">
                Customer Information
              </h2>

              {canEditCustomer && !editingCustomer && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setEditingCustomer(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50"
                >
                  <Pencil size={14} />
                  Edit
                </button>
              )}
            </div>

            {customerHistory && (
              <div
                className={`mt-4 rounded-xl p-3 text-xs ${
                  ["risky", "blocked"].includes(customerHistory.badge)
                    ? "bg-red-50 text-red-800"
                    : "bg-slate-50 text-slate-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <CustomerBadge badge={customerHistory.badge} />
                  <Link to="/admin/customers" className="font-bold text-indigo-600">
                    All customers
                  </Link>
                </div>
                <p className="mt-2">
                  {customerHistory.order_count} order(s) ·{" "}
                  {customerHistory.delivered_count} delivered ·{" "}
                  <strong>
                    {customerHistory.returned_count} returned
                  </strong>{" "}
                  · {customerHistory.cancelled_count} cancelled
                </p>
                {customerHistory.note && (
                  <p className="mt-1 font-semibold">
                    Note: {customerHistory.note}
                  </p>
                )}
              </div>
            )}

            {editingCustomer && customer ? (
              <div className="mt-5 space-y-3 text-sm">
                {[
                  ["customerName", "Name", "text"],
                  ["phone", "Phone (01XXXXXXXXX)", "tel"],
                  ["district", "District", "text"],
                  ["upazila", "Upazila / Thana", "text"],
                ].map(([key, label, type]) => (
                  <label key={key} className="block">
                    <span className="text-slate-500">
                      {label}
                    </span>
                    <input
                      type={type}
                      value={customer[key]}
                      disabled={isBusy}
                      onChange={(event) => {
                        setCustomer((previous) => ({
                          ...previous,
                          [key]: event.target.value,
                        }));
                        setSuccess("");
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 font-semibold outline-none focus:border-indigo-500"
                    />
                  </label>
                ))}

                <label className="block">
                  <span className="text-slate-500">
                    Address
                  </span>
                  <textarea
                    rows={3}
                    value={customer.address}
                    disabled={isBusy}
                    onChange={(event) => {
                      setCustomer((previous) => ({
                        ...previous,
                        address: event.target.value,
                      }));
                      setSuccess("");
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 font-semibold outline-none focus:border-indigo-500"
                  />
                </label>

                <p className="text-xs text-slate-500">
                  Changing the district between Dhaka and
                  outside Dhaka updates the delivery charge
                  when you save.
                </p>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setCustomer(customerFromOrder(order));
                    setEditingCustomer(false);
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-red-600"
                >
                  Discard customer changes
                </button>
              </div>
            ) : (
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
            )}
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
              Confirming deducts stock once. Cancelled
              or returned orders get their stock back.
              Delivered COD orders are marked paid.
            </p>

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Payment Status

              <select
                value={paymentStatus}
                disabled={isBusy}
                onChange={(event) => {
                  setPaymentStatus(event.target.value);
                  setSuccess("");
                }}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 capitalize outline-none focus:border-indigo-500 disabled:opacity-50"
              >
                {paymentStatuses.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Discount (৳)

              <input
                type="number"
                min="0"
                step="1"
                value={discount}
                disabled={isBusy || !canEditCustomer}
                onChange={(event) => {
                  setDiscount(event.target.value);
                  setSuccess("");
                }}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 outline-none focus:border-indigo-500 disabled:opacity-50"
              />

              <span className="mt-1.5 block text-xs font-normal text-slate-500">
                {canEditCustomer
                  ? "Discount agreed on the phone. The new total is used for the courier COD amount."
                  : "Discount is locked after shipping or courier booking."}
              </span>
            </label>

            {/* COURIER COST (for profit report) */}
            <label className="mt-5 block text-sm font-semibold text-slate-700">
              Courier charge you paid (৳)

              <input
                type="number"
                min="0"
                step="0.01"
                value={courierCost}
                disabled={isBusy}
                placeholder={
                  defaultCourierCost !== null
                    ? `Default ৳${defaultCourierCost}`
                    : "Default rate"
                }
                onChange={(event) => {
                  setCourierCost(event.target.value);
                  setSuccess("");
                }}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 outline-none focus:border-indigo-500 disabled:opacity-50"
              />

              <span className="mt-1.5 block text-xs font-normal text-slate-500">
                Leave empty to use the default rate from Settings. Only for your profit report.
              </span>
            </label>

            {/* RETURN / PARTIAL DELIVERY COLLECTION */}
            {status === "returned" && (
              <label className="mt-5 block rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
                Amount collected from customer (৳)

                <input
                  type="number"
                  min="0"
                  step="1"
                  max={order.total}
                  value={returnCollected}
                  disabled={isBusy}
                  onChange={(event) => {
                    setReturnCollected(event.target.value);
                    setSuccess("");
                  }}
                  className="mt-2 w-full rounded-xl border border-amber-200 bg-white p-3 outline-none focus:border-amber-500 disabled:opacity-50"
                />

                <span className="mt-1.5 block text-xs font-normal">
                  Partial delivery: if the customer paid the delivery
                  charge (or any amount) and returned the product, enter
                  it here. 0 if nothing was paid.
                </span>

                {order.deliveryCharge > 0 && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      setReturnCollected(String(order.deliveryCharge))
                    }
                    className="mt-2 text-xs font-bold underline"
                  >
                    Customer paid delivery charge (৳{order.deliveryCharge})
                  </button>
                )}
              </label>
            )}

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

            {discountValue > 0 && (
              <div className="flex justify-between text-sm text-green-700">
                <span>Discount</span>
                <strong>
                  −{formatMoney(discountValue)}
                </strong>
              </div>
            )}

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

        {/* STATUS HISTORY */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <History size={19} className="text-indigo-600" />
            Order Timeline
          </h2>

          {history.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No status changes recorded yet.
            </p>
          ) : (
            <ol className="mt-5 space-y-4 border-l-2 border-slate-100 pl-5">
              {history.map((entry) => (
                <li key={entry.id} className="relative">
                  <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-indigo-600 ring-2 ring-indigo-100" />

                  <p className="text-sm font-bold capitalize text-slate-900">
                    {entry.from_status &&
                    entry.from_status !== entry.to_status
                      ? `${entry.from_status} → ${entry.to_status}`
                      : entry.to_status}
                  </p>

                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDateTime(entry.changed_at)}
                    {entry.changed_by
                      ? ` · ${entry.changed_by}`
                      : ""}
                  </p>

                  {entry.note && (
                    <p className="mt-1 text-xs text-slate-600">
                      {entry.note}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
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
            All order, payment and stock changes are
            saved in the database and recorded in the
            order timeline.
          </p>
        </div>
      </div>
    </main>
  );
}
