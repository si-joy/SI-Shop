import { optimizeImage } from "../lib/image";

import { useEffect, useRef, useState } from "react";
import { trackMeta } from "../lib/metaPixel";

import {
  ShoppingBag,
  UserRound,
  Truck,
  MapPin,
  Phone,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  PackageCheck,
  FileDown,
  Plus,
  Minus,
  Trash2,
} from "lucide-react";

import {
  Link,
  useLocation,
} from "react-router-dom";

import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";
import SearchableLocation from "../components/SearchableLocation";

import {
  districtOptions,
  getUpazilaOptions,
} from "../data/locationHelpers";

const phoneRegex = /^01[3-9][0-9]{8}$/;

const initialForm = {
  customerName: "",
  phone: "",
  district: "",
  upazila: "",
  address: "",
};

const money = (amount) =>
  `৳${Number(amount || 0).toLocaleString("en-BD")}`;

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base text-slate-900 outline-none sm:px-4 sm:py-3.5 sm:text-sm transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

import AccountSetupCard from "../components/AccountSetupCard";
import { API_URL } from "../lib/api";

export default function Checkout() {
  const location = useLocation();
  const orderRequestId = useRef(crypto.randomUUID());

  const {
    cartItems,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();

  const {
    products,
    productsLoading,
  } = useAdminData();

  const buyNowProduct =
    location.state?.buyNow === true
      ? location.state.product
      : null;

  const isBuyNow = Boolean(buyNowProduct);

  const [buyNowItems, setBuyNowItems] = useState(
    () => buyNowProduct ? [{ ...buyNowProduct }] : []
  );

  const [form, setForm] = useState(initialForm);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);

  // LOGGED-IN CUSTOMER: fill name and phone so the order joins their account
  useEffect(() => {
    let cancelled = false;

    fetch(`${API_URL}/api/store/account/me`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then((response) => response.json())
      .then((json) => {
        const account = json?.account;
        if (cancelled || !account) return;

        const last = account.lastAddress;

        // Fill only empty fields, never overwrite what the customer typed
        setForm((current) => {
          const sameArea = !current.district || current.district === last?.district;

          return {
            ...current,
            customerName: current.customerName || account.name || "",
            phone: current.phone || account.phone,
            district: current.district || last?.district || "",
            upazila: current.upazila || (sameArea ? last?.upazila || "" : ""),
            address: current.address || last?.address || "",
          };
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const checkoutItems = isBuyNow
    ? buyNowItems
    : cartItems;

  const checkoutCount = checkoutItems.reduce(
    (total, item) =>
      total + Number(item.quantity || 0),
    0
  );

  // META PIXEL: checkout started (once per visit)
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || checkoutItems.length === 0) return;
    checkoutTracked.current = true;
    trackMeta("InitiateCheckout", {
      content_ids: checkoutItems.map((item) => String(item.id ?? item.slug)),
      num_items: checkoutCount,
      value: checkoutItems.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
        0
      ),
    });
  }, [checkoutItems, checkoutCount]);

  const getCurrentProduct = (item) =>
    products.find(
      (product) =>
        String(product.id) === String(item.id) ||
        product.slug === item.slug
    );

  const checkoutSubtotal = checkoutItems.reduce(
    (total, item) => {
      const currentProduct = getCurrentProduct(item);

      const price = currentProduct
        ? Number(currentProduct.price)
        : Number(item.price || 0);

      return total + price * Number(item.quantity || 0);
    },
    0
  );

  const isPhoneValid = phoneRegex.test(form.phone);

  const selectedDistrict = districtOptions.find(
    (option) => option.value === form.district
  );

  const normalizedDistrict =
    form.district.trim().toLowerCase();

  const isDhakaDistrict =
    normalizedDistrict === "dhaka" ||
    normalizedDistrict === "ঢাকা" ||
    Boolean(
      selectedDistrict?.label
        ?.toLowerCase()
        .includes("(dhaka)")
    );

  const deliveryCharge = form.district
    ? isDhakaDistrict ? 70 : 130
    : 0;

  const grandTotal = checkoutSubtotal + deliveryCharge;

  // FORM INPUT
  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormMessage("");

    if (name === "phone") {
      setForm((previous) => ({
        ...previous,
        phone: value.replace(/\D/g, "").slice(0, 11),
      }));
      return;
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleDistrictChange = (district) => {
    setForm((previous) => ({
      ...previous,
      district,
      upazila: "",
    }));
    setFormMessage("");
  };

  const handleUpazilaChange = (upazila) => {
    setForm((previous) => ({
      ...previous,
      upazila,
    }));
    setFormMessage("");
  };

  const showError = (message) => {
    setFormMessage(message);
  };

  // QUANTITY
  const changeCheckoutQuantity = (slug, quantity) => {
    if (submitting) return;

    const item = checkoutItems.find(
      (product) => product.slug === slug
    );

    if (!item) return;

    const currentProduct = getCurrentProduct(item);
    const stock = Number(currentProduct?.stock || 0);

    if (
      quantity < 1 ||
      !currentProduct ||
      currentProduct.isActive !== true ||
      quantity > stock
    ) {
      showError(
        "স্টকে এত পরিমাণ নেই। পরিমাণ কমিয়ে আবার চেষ্টা করুন।"
      );
      return;
    }

    setFormMessage("");

    if (isBuyNow) {
      setBuyNowItems((items) =>
        items.map((product) =>
          product.slug === slug
            ? { ...product, quantity }
            : product
        )
      );
    } else {
      updateQuantity(slug, quantity);
    }
  };

  const increaseQuantity = (item) => {
    changeCheckoutQuantity(
      item.slug,
      Number(item.quantity) + 1
    );
  };

  const decreaseQuantity = (item) => {
    if (Number(item.quantity) > 1) {
      changeCheckoutQuantity(
        item.slug,
        Number(item.quantity) - 1
      );
    }
  };

  const removeProduct = (item) => {
    if (submitting) return;

    if (isBuyNow) {
      setBuyNowItems((items) =>
        items.filter(
          (product) => product.slug !== item.slug
        )
      );
    } else {
      removeFromCart(item.slug);
    }

    setFormMessage("");
  };

  // NEON CHECKOUT
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submitting || placedOrder) return;

    setPhoneTouched(true);
    setFormMessage("");

    if (form.customerName.trim().length < 2) {
      showError("আপনার পুরো নাম লিখুন।");
      return;
    }

    if (!isPhoneValid) {
      showError(
        "সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন।"
      );
      return;
    }

    if (!form.district.trim()) {
      showError("জেলা বেছে নিন।");
      return;
    }

    if (!form.upazila.trim()) {
      showError("থানা / উপজেলা বেছে নিন।");
      return;
    }

    if (form.address.trim().length < 5) {
      showError("অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন।");
      return;
    }

    if (checkoutItems.length === 0) {
      showError(
        "কার্টে কোনো প্রোডাক্ট নেই।"
      );
      return;
    }

    if (productsLoading) {
      showError(
        "প্রোডাক্ট লোড হচ্ছে। একটু পরে আবার চেষ্টা করুন।"
      );
      return;
    }

    const orderItems = [];

    for (const item of checkoutItems) {
      const currentProduct = getCurrentProduct(item);

      if (
        !currentProduct ||
        currentProduct.isActive !== true
      ) {
        showError(
          `${item.name} is no longer available.`
        );
        return;
      }

      const quantity = Number(item.quantity);
      const stock = Number(currentProduct.stock);

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > stock
      ) {
        showError(
          `Not enough stock for ${currentProduct.name}. Please reduce the quantity.`
        );
        return;
      }

      orderItems.push({
        product_id: currentProduct.id,
        quantity,
      });
    }

    const uniqueProductIds = new Set(
      orderItems.map((item) => item.product_id)
    );

    if (uniqueProductIds.size !== orderItems.length) {
      showError(
        "অর্ডারে একই প্রোডাক্ট দুইবার আছে।"
      );
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(
        `${API_URL}/api/store/checkout`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            requestId: orderRequestId.current,
            customerName: form.customerName.trim(),
            phone: form.phone,
            district: form.district.trim(),
            upazila: form.upazila.trim(),
            address: form.address.trim(),
            items: orderItems,
          }),
        }
      );

      const data = await response
        .json()
        .catch(() => null);

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.message ||
          "অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।"
        );
      }

      // Same event ID as the server's Conversions API Purchase
      trackMeta(
        "Purchase",
        {
          currency: "BDT",
          value: Number(data.total),
          content_type: "product",
          content_ids: orderItems.map((item) => String(item.product_id)),
          num_items: orderItems.reduce((sum, item) => sum + Number(item.quantity), 0),
        },
        { eventId: `purchase-${data.orderId}`, serverCopy: false }
      );

      setPlacedOrder({
        id: data.orderId,
        estimatedTotal: Number(data.total),
        paymentMethod: data.paymentMethod || "cod",
        status: data.status || "pending",
      });

      // Keep a separate Buy Now cart intact; clear the saved cart
      // only after the backend has confirmed a regular cart order.
      if (!isBuyNow) {
        clearCart();
      }
    } catch (error) {
      console.error("Neon checkout error:", error);

      showError(
        error.message ||
        "অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।"
      );
    } finally {
      setSubmitting(false);
    }
  };

  // SUCCESS PAGE
  if (placedOrder) {
    return (
      <main className="flex min-h-[75vh] items-center justify-center bg-slate-50 px-4 py-16">
        <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-12">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-50 text-green-600">
            <CheckCircle2 size={42} />
          </div>

          <h1 className="mt-6 text-3xl font-extrabold text-slate-900">
            অর্ডার হয়ে গেছে!
          </h1>

          <p className="mt-4 text-sm leading-7 text-slate-500">
            আপনার অর্ডার সফলভাবে গ্রহণ করা হয়েছে।
            Cash on Delivery-এর মাধ্যমে পণ্য
            হাতে পাওয়ার পর টাকা পরিশোধ করবেন।
          </p>

          <div className="mt-6 rounded-2xl bg-indigo-50 p-5 text-left">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Order ID
            </p>

            <p className="mt-2 break-all text-sm font-bold text-slate-900">
              {placedOrder.id}
            </p>

            <div className="mt-4 flex justify-between text-sm">
              <span className="text-slate-600">
                মোট
              </span>
              <strong className="text-indigo-600">
                {money(placedOrder.estimatedTotal)}
              </strong>
            </div>

            <div className="mt-3 flex justify-between text-sm">
              <span className="text-slate-600">
                পেমেন্ট
              </span>
              <strong className="text-slate-900">
                ক্যাশ অন ডেলিভারি
              </strong>
            </div>

            <div className="mt-3 flex justify-between text-sm">
              <span className="text-slate-600">
                অবস্থা
              </span>
              <strong className="text-slate-900">
                {placedOrder.status === "pending" ? "কনফার্মের অপেক্ষায়" : placedOrder.status}
              </strong>
            </div>
          </div>

          <p className="mt-4 text-xs leading-6 text-slate-500">
            আমরা শিগগিরই ফোন করে অর্ডার কনফার্ম করব। ফোনটা খোলা রাখুন।
          </p>

          <AccountSetupCard orderId={placedOrder.id} />

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              to={`/order/${placedOrder.id}/invoice`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-6 py-3 text-sm font-bold text-indigo-600 transition hover:bg-indigo-50"
            >
              <FileDown size={18} />
              ইনভয়েস ডাউনলোড
            </Link>

            <Link
              to="/shop"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
            >
              আরও কেনাকাটা করুন
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="si-checkout-page min-h-screen bg-mist px-3 py-4 sm:px-6 sm:py-8 md:py-12">
      <div className="mx-auto max-w-6xl">
        {/* HEADER */}
        <div className="mb-4 px-1 sm:mb-8 sm:px-0">
          <h1 className="text-2xl font-bold text-ink sm:text-4xl">
            অর্ডার সম্পন্ন করুন
          </h1>

          <p className="mt-1 text-[13px] leading-5 text-slate-500 sm:mt-2 sm:text-base">
            নাম, ফোন আর ঠিকানা দিন। অগ্রিম টাকা লাগবে না — পণ্য হাতে পেয়ে দাম দেবেন।
          </p>
        </div>

        {/* CHECKOUT GRID */}
        <div className="grid grid-cols-1 items-start gap-3 sm:gap-7 lg:grid-cols-[1.3fr_1fr]">
          {/* DELIVERY INFORMATION */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-8">
            <div className="mb-4 flex items-center gap-3 sm:mb-7">
              <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 sm:p-3">
                <UserRound size={22} />
              </div>

              <div>
                <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  ডেলিভারির তথ্য
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  আপনার নাম, মোবাইল নম্বর ও ঠিকানা দিন।
                </p>
              </div>
            </div>

            <form
              id="si-shop-checkout-form"
              onSubmit={handleSubmit}
              className="space-y-3.5 sm:space-y-5"
            >
              {/* FULL NAME */}
              <div>
                <label
                  htmlFor="customerName"
                  className="mb-1.5 block text-sm font-semibold text-slate-700 sm:mb-2"
                >
                  আপনার নাম{" "}
                  <span className="text-red-500">*</span>
                </label>

                <input
                  id="customerName"
                  type="text"
                  name="customerName"
                  value={form.customerName}
                  onChange={handleChange}
                  placeholder="আপনার সম্পূর্ণ নাম লিখুন"
                  autoComplete="name"
                  maxLength={150}
                  required
                  disabled={submitting}
                  className={inputClass}
                />
              </div>

              {/* MOBILE NUMBER */}
              <div>
                <label
                  htmlFor="phone"
                  className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-slate-700 sm:mb-2"
                >
                  <Phone size={15} />
                  মোবাইল নম্বর
                  <span className="text-red-500">*</span>
                </label>

                <input
                  id="phone"
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  onBlur={() => setPhoneTouched(true)}
                  placeholder="01XXXXXXXXX"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  minLength={11}
                  maxLength={11}
                  pattern="01[3-9][0-9]{8}"
                  title="সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন"
                  required
                  disabled={submitting}
                  className={`${inputClass} ${
                    phoneTouched && !isPhoneValid
                      ? "border-red-400 focus:border-red-500"
                      : ""
                  }`}
                />

                {phoneTouched && !isPhoneValid ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-red-500">
                    <AlertCircle size={14} />
                    সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">
                    ১১ সংখ্যার মোবাইল নম্বর (01XXXXXXXXX)
                  </p>
                )}
              </div>

              {/* DISTRICT AND UPAZILA */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-5">
                <SearchableLocation
                  label="জেলা"
                  placeholder="জেলা খুঁজুন বা বেছে নিন"
                  options={districtOptions}
                  value={form.district}
                  onChange={handleDistrictChange}
                  required
                  disabled={submitting}
                />

                <SearchableLocation
                  label="থানা / উপজেলা"
                  placeholder="থানা খুঁজুন বা লিখুন"
                  options={getUpazilaOptions(form.district)}
                  value={form.upazila}
                  onChange={handleUpazilaChange}
                  disabled={!form.district || submitting}
                  required
                />
              </div>

              {/* DELIVERY NOTE */}
              {form.district && (
                <div className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50 p-3 sm:p-4">
                  <Truck
                    size={19}
                    className="mt-0.5 shrink-0 text-indigo-600"
                  />

                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      ডেলিভারি চার্জ:{" "}
                      {money(deliveryCharge)}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {isDhakaDistrict
                        ? "ঢাকা জেলার ভেতরে — ৳70"
                        : "ঢাকা জেলার বাইরে — ৳130"}
                    </p>
                  </div>
                </div>
              )}

              {/* ADDRESS */}
              <div>
                <label
                  htmlFor="address"
                  className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-slate-700 sm:mb-2"
                >
                  <MapPin size={15} />
                  সম্পূর্ণ ঠিকানা
                  <span className="text-red-500">*</span>
                </label>

                <textarea
                  id="address"
                  name="address"
                  value={form.address}
                  onChange={handleChange}
                  placeholder="বাসা, রোড, এলাকা বা গ্রামের নাম লিখুন"
                  rows={4}
                  maxLength={500}
                  required
                  disabled={submitting}
                  className={`${inputClass} resize-none`}
                />
              </div>
            </form>
          </section>

          {/* ORDER SUMMARY */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7">
            <div className="mb-4 flex items-center gap-3 sm:mb-6">
              <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 sm:p-2.5">
                <ShoppingBag size={21} />
              </div>

              <div>
                <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  আপনার অর্ডার
                </h2>
                <p className="text-xs text-slate-500">
                  {checkoutCount}টি প্রোডাক্ট
                </p>
              </div>
            </div>

            {/* PRODUCT LIST */}
            <div className="space-y-3 sm:space-y-5">
              {checkoutItems.length > 0 ? (
                checkoutItems.map((item) => {
                  const currentProduct =
                    getCurrentProduct(item);

                  const currentPrice = currentProduct
                    ? Number(currentProduct.price)
                    : Number(item.price || 0);

                  const currentStock = Number(
                    currentProduct?.stock || 0
                  );

                  return (
                    <div
                      key={item.slug}
                      className="flex gap-3 border-b border-slate-100 pb-3 last:border-b-0 last:pb-0 sm:pb-5"
                    >
                      {/* PRODUCT IMAGE */}
                      <div className="shrink-0">
                        <img
                          src={optimizeImage(
                            currentProduct?.image ||
                              item.image,
                            160
                          )}
                          loading="lazy"
                          decoding="async"
                          alt={item.name}
                          className="h-16 w-16 rounded-xl border border-slate-100 bg-slate-50 object-cover sm:h-20 sm:w-20"
                        />
                      </div>

                      {/* PRODUCT DETAILS */}
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 text-sm font-bold leading-5 text-slate-900">
                          {currentProduct?.name ||
                            item.name}
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          {money(currentPrice)} per item
                        </p>

                        {!productsLoading &&
                          (!currentProduct ||
                            currentProduct.isActive !== true ||
                            currentStock < Number(item.quantity)) && (
                            <p className="mt-2 text-xs font-semibold text-red-600">
                              Product unavailable or insufficient stock.
                            </p>
                          )}

                        {/* QUANTITY AND TOTAL */}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 sm:mt-3">
                          <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                            <button
                              type="button"
                              onClick={() =>
                                decreaseQuantity(item)
                              }
                              disabled={
                                submitting ||
                                Number(item.quantity) <= 1
                              }
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="flex h-8 w-8 items-center justify-center text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Minus size={14} />
                            </button>

                            <span className="flex h-8 min-w-8 items-center justify-center border-x border-slate-200 px-2 text-xs font-bold text-slate-900">
                              {item.quantity}
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                increaseQuantity(item)
                              }
                              disabled={
                                submitting ||
                                !currentProduct ||
                                currentProduct.isActive !== true ||
                                Number(item.quantity) >= currentStock
                              }
                              aria-label={`Increase quantity of ${item.name}`}
                              className="flex h-8 w-8 items-center justify-center text-slate-600 transition hover:bg-slate-100 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <Plus size={14} />
                            </button>
                          </div>

                          <strong className="text-sm font-extrabold text-slate-900">
                            {money(
                              currentPrice *
                                Number(item.quantity)
                            )}
                          </strong>
                        </div>

                        {/* REMOVE */}
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => removeProduct(item)}
                          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-400 transition hover:text-red-500 disabled:opacity-50"
                        >
                          <Trash2 size={13} />
                          বাদ দিন
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center">
                  <ShoppingBag
                    size={32}
                    className="mx-auto text-slate-300"
                  />

                  <p className="mt-3 text-sm text-slate-500">
                    কার্টে কোনো প্রোডাক্ট নেই।
                  </p>

                  <Link
                    to="/shop"
                    className="mt-3 inline-block text-sm font-semibold text-indigo-600"
                  >
                    আরও কেনাকাটা করুন
                  </Link>
                </div>
              )}
            </div>

            {/* PRICING SUMMARY */}
            <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 sm:mt-7 sm:space-y-4 sm:pt-5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-slate-500">
                  প্রোডাক্টের দাম
                </span>
                <strong className="text-slate-900">
                  {money(checkoutSubtotal)}
                </strong>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-slate-500">
                  <Truck size={17} />
                  ডেলিভারি চার্জ
                </span>

                <strong className="text-slate-900">
                  {form.district
                    ? money(deliveryCharge)
                    : "জেলা বেছে নিন"}
                </strong>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3 sm:pt-4">
                <span className="text-base font-extrabold text-slate-900 sm:text-lg">
                  সর্বমোট
                </span>

                <span className="text-xl font-extrabold text-indigo-600">
                  {form.district
                    ? money(grandTotal)
                    : "—"}
                </span>
              </div>
            </div>

            {/* CASH ON DELIVERY */}
            <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50 p-3 sm:mt-6 sm:p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={20}
                  className="mt-0.5 shrink-0 text-indigo-600"
                />

                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    ক্যাশ অন ডেলিভারি
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    পণ্য হাতে পাওয়ার পর টাকা পরিশোধ করুন।
                  </p>
                </div>
              </div>
            </div>

            {/* FORM ERROR */}
            {formMessage && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {formMessage}
              </div>
            )}

            {/* ORDER BUTTON */}
            <button
              type="submit"
              form="si-shop-checkout-form"
              disabled={
                checkoutItems.length === 0 ||
                submitting ||
                productsLoading
              }
              className="si-shop-cta mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-semibold transition disabled:cursor-not-allowed sm:mt-6 sm:py-4"
            >
              <PackageCheck size={19} />

              {submitting
                ? "অর্ডার পাঠানো হচ্ছে..."
                : productsLoading
                ? "লোড হচ্ছে..."
                : "অর্ডার কনফার্ম করুন"}
            </button>

            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-400">
              <ShieldCheck size={14} />
              ক্যাশ অন ডেলিভারি
            </div>

            <Link
              to="/shop"
              className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-indigo-600"
            >
              <ArrowLeft size={16} />
              আরও কেনাকাটা করুন
            </Link>
          </section>
        </div>
      </div>
    </main>
  );
}
