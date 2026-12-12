import { imageSrcSet, optimizeImage } from "../lib/image";

import { useEffect, useState } from "react";
import { trackMeta } from "../lib/metaPixel";

import {
  useParams,
  Link,
  useNavigate,
} from "react-router-dom";
import DOMPurify from "dompurify";

import { descriptionToHtml } from "../lib/descriptionToHtml";

import RelatedProducts from "../components/RelatedProducts";

import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";

import {
  ShoppingCart,
  Plus,
  Minus,
  ArrowLeft,
  CheckCircle2,
  Truck,
  ShieldCheck,
  Zap,
  PackageX,
  FileText,
} from "lucide-react";

// FORMAT PRICE
const money = (value) =>
  `৳${Number(value || 0).toLocaleString("en-BD")}`;

// CALCULATE DISCOUNT
const getDiscountPercent = (product) => {
  const price = Number(product?.price || 0);
  const regularPrice = Number(
    product?.regularPrice || 0
  );

  if (!regularPrice || regularPrice <= price) {
    return 0;
  }

  return Math.round(
    ((regularPrice - price) / regularPrice) * 100
  );
};

export default function ProductDetails() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const { products } = useAdminData();

  const {
    addToCart,
    setIsCartOpen,
  } = useCart();

  // FIND PRODUCT FROM DASHBOARD
  // Old links (e.g. from the Webflow site or ads) can have "---" where the
  // current slug has "-", so if there is no exact match, compare them with
  // repeated dashes folded into one.
  const foldDashes = (value) =>
    String(value || "").toLowerCase().replace(/-+/g, "-").replace(/^-|-$/g, "");

  const product =
    products.find((item) => item.slug === slug && item.isActive === true) ||
    products.find(
      (item) => item.isActive === true && foldDashes(item.slug) === foldDashes(slug)
    );

  // Show the product's current address in the browser bar
  useEffect(() => {
    if (product && product.slug !== slug) {
      navigate(`/product/${product.slug}`, { replace: true });
    }
  }, [product, slug, navigate]);

  // PRODUCT STATES
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);

  // RESET ON PRODUCT CHANGE
  useEffect(() => {
    setQuantity(1);
    setActiveImage(0);
  }, [slug]);

  // META PIXEL: product viewed (once per product)
  const productId = product?.id;
  useEffect(() => {
    if (!productId) return;
    trackMeta("ViewContent", {
      content_ids: [String(productId)],
      content_name: product.name,
      value: Number(product.price || 0),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  // DYNAMIC GALLERY IMAGES
  const productImages = product
    ? [
        product.image,
        ...(Array.isArray(product.images)
          ? product.images
          : []),
      ].filter(Boolean)
    : [];

  const currentImage =
    productImages[activeImage] ||
    productImages[0] ||
    "";

  const price = Number(product?.price || 0);

  const stock = Math.max(
    0,
    Math.floor(Number(product?.stock || 0))
  );

  const available = !!product && stock > 0;

  const discountPercent = getDiscountPercent(product);

  // QUANTITY INCREASE
  const increase = () => {
    if (!available) return;

    setQuantity((previous) =>
      Math.min(previous + 1, stock)
    );
  };

  // QUANTITY DECREASE
  const decrease = () => {
    setQuantity((previous) =>
      Math.max(previous - 1, 1)
    );
  };

  // ADD TO CART + FLYING ANIMATION
  const handleAddToCart = () => {
    if (!product || !available) return;

    const safeQuantity = Math.min(
      Math.max(quantity, 1),
      stock
    );

    const productImage = document.getElementById(
      "product-details-image"
    );

    const cartButton = document.getElementById(
      "navbar-cart"
    );

    if (productImage && cartButton && currentImage) {
      window.dispatchEvent(
        new CustomEvent("si-shop:fly-to-cart", {
          detail: {
            image: currentImage,
            startRect:
              productImage.getBoundingClientRect(),
            endRect:
              cartButton.getBoundingClientRect(),
          },
        })
      );
    }

    // true = open the cart drawer right away
    addToCart(product, safeQuantity, true);
  };

  // BUY NOW - ONLY SELECTED PRODUCT
  const handleBuyNow = () => {
    if (!product || !available) return;

    const safeQuantity = Math.min(
      Math.max(quantity, 1),
      stock
    );

    setIsCartOpen(false);

    navigate("/checkout", {
      state: {
        buyNow: true,
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          image: product.image,
          price,
          quantity: safeQuantity,
        },
      },
    });
  };

  // PRODUCT NOT FOUND
  if (!product) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-background px-4 py-16">
        <div className="w-full max-w-lg rounded-3xl border border-line bg-surface px-6 py-14 text-center shadow-sm">

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-hover text-brand">
            <PackageX size={38} />
          </div>

          <h1 className="mt-6 text-2xl font-extrabold text-foreground">
            Product Not Found
          </h1>

          <p className="mt-3 text-sm leading-7 text-muted">
            Sorry, this product is currently
            unavailable or has been removed.
          </p>

          <Link
            to="/shop"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-action px-6 py-3 text-sm font-bold text-white transition hover:bg-action-hover"
          >
            <ArrowLeft size={17} />
            All products
          </Link>

        </div>
      </main>
    );
  }

  return (
    <main className="si-detail-page min-h-screen bg-surface sm:bg-background">

      <div className="si-container pb-8 sm:px-6 sm:py-10 lg:py-16">

        {/* BACK TO SHOP */}
        <Link
          to="/shop"
          className="mb-8 hidden items-center gap-2 text-sm font-semibold text-muted transition hover:text-brand sm:inline-flex"
        >
          <ArrowLeft size={17} />
          Back to Shop
        </Link>

        {/* PRODUCT DETAILS CARD */}
        <div className="grid grid-cols-1 gap-5 bg-surface sm:gap-10 sm:rounded-3xl sm:border sm:border-line sm:p-5 sm:shadow-sm md:grid-cols-2 md:p-10 lg:gap-14">

          {/* PRODUCT IMAGE GALLERY */}
          <div className="min-w-0">

            {/* MAIN IMAGE */}
            <div className="relative mx-4 mt-3 aspect-square overflow-hidden rounded-2xl bg-background sm:mx-0 sm:mt-0">

              {currentImage ? (
                <img
                  id="product-details-image"
                  src={optimizeImage(currentImage, 800)}
                  srcSet={imageSrcSet(currentImage, 800)}
                  fetchPriority="high"
                  decoding="async"
                  alt={`${product.name} - Image ${activeImage + 1}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-muted">
                  <PackageX size={48} />
                  <span className="text-sm font-medium">
                    No Product Image
                  </span>
                </div>
              )}

              {/* DISCOUNT BADGE */}
              {discountPercent > 0 && (
                <span className="si-shop-price absolute left-4 top-4 rounded-lg bg-glow px-2.5 py-1.5 text-xs font-bold text-white">
                  {discountPercent}% off
                </span>
              )}

              {/* BEST SELLER BADGE */}
              {product.isBestSeller === true && (
                <span className="absolute right-4 top-4 rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-md">
                  Best Seller
                </span>
              )}

            </div>

            {/* IMAGE THUMBNAILS */}
            {productImages.length > 1 && (
              <div className="mt-2.5 grid grid-cols-5 gap-2 px-4 sm:mt-4 sm:gap-3 sm:px-0">

                {productImages.map((image, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() =>
                      setActiveImage(index)
                    }
                    aria-label={`View product image ${index + 1}`}
                    aria-pressed={activeImage === index}
                    className={`aspect-square overflow-hidden rounded-lg border-2 transition sm:rounded-xl ${
                      activeImage === index
                        ? "border-indigo-600"
                        : "border-line hover:border-indigo-300"
                    }`}
                  >
                    <img
                      src={optimizeImage(image, 160)}
                      loading="lazy"
                      decoding="async"
                      alt={`${product.name} thumbnail ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}

              </div>
            )}

          </div>

          {/* PRODUCT INFORMATION */}
          <div className="flex flex-col px-4 sm:px-0">

            {/* PRODUCT NAME */}
            <h1 className="text-xl font-bold leading-snug text-foreground sm:text-2xl lg:text-[28px]">
              {product.name}
            </h1>

            {/* PRODUCT PRICE */}
            <div className="mt-3 flex flex-wrap items-center gap-3">

              <span className="si-shop-price text-2xl font-bold text-foreground sm:text-3xl">
                {money(price)}
              </span>

              {discountPercent > 0 && (
                <>
                  <span className="si-shop-price text-lg text-muted line-through">
                    {money(product.regularPrice)}
                  </span>

                  <span className="rounded-lg bg-glow px-2.5 py-1 text-xs font-bold text-white">
                    {discountPercent}% off
                  </span>
                </>
              )}

            </div>

            {/* STOCK STATUS */}
            <div
              className={`mt-3 flex items-center gap-2 text-sm font-semibold ${
                available
                  ? "text-success"
                  : "text-danger"
              }`}
            >
              <CheckCircle2 size={18} />

              {available
                ? "In stock"
                : "Out of stock"}
            </div>

            {/* SHORT DESCRIPTION */}
            {product.shortDescription?.trim() ? (
              <p className="mt-4 hidden whitespace-pre-line text-sm leading-6 text-secondary sm:block">
                {product.shortDescription}
              </p>
            ) : null}

            <div className="my-5 border-t border-line" />

            {/* QUANTITY */}
            <div className="flex items-center gap-4">
            <p className="text-sm font-bold text-foreground">
              Quantity
            </p>

            <div className="flex w-fit items-center overflow-hidden rounded-xl border border-line">

              {/* DECREASE */}
              <button
                type="button"
                onClick={decrease}
                disabled={!available || quantity <= 1}
                aria-label="Decrease quantity"
                className="flex h-11 w-11 items-center justify-center transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus size={18} />
              </button>

              {/* QUANTITY VALUE */}
              <span className="flex h-11 min-w-11 items-center justify-center border-x border-line text-base font-bold">
                {Math.min(quantity, Math.max(1, stock))}
              </span>

              {/* INCREASE */}
              <button
                type="button"
                onClick={increase}
                disabled={!available || quantity >= stock}
                aria-label="Increase quantity"
                className="flex h-11 w-11 items-center justify-center transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus size={18} />
              </button>

            </div>
            </div>

            {/* ADD TO CART AND BUY NOW */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">

              {/* BUY NOW */}
              <button
                type="button"
                disabled={!available}
                onClick={handleBuyNow}
                className="si-shop-cta flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-base font-semibold transition disabled:cursor-not-allowed"
              >
                <Zap size={19} />

                {available
                  ? `Order now — ${money(
                      price * Math.min(quantity, stock)
                    )}`
                  : "Out of stock"}
              </button>

              {/* ADD TO CART */}
              <button
                type="button"
                disabled={!available}
                onClick={handleAddToCart}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-indigo-600 bg-surface px-4 py-3.5 text-sm font-bold text-brand transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingCart size={19} />

                {available
                  ? "Add to cart"
                  : "Out of stock"}
              </button>

            </div>

            {/* BENEFITS */}
            <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">

              <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                <Truck
                  size={18}
                  className="text-brand"
                />
                Delivery across Bangladesh
              </div>

              <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                <ShieldCheck
                  size={18}
                  className="text-brand"
                />
                Cash on delivery
              </div>

            </div>

          </div>
        </div>

        {/* DYNAMIC PRODUCT DESCRIPTION */}
        <section className="mt-8 overflow-hidden border-y border-line bg-surface sm:mt-10 sm:rounded-2xl sm:border">

          {/* DESCRIPTION HEADER */}
          <div className="flex items-center gap-3 border-b border-line px-4 py-4 sm:px-8 sm:py-5">
            <FileText size={20} className="text-muted" aria-hidden="true" />
            <h2 className="text-xl font-bold text-foreground">
              Description
            </h2>

          </div>

        
          
{/* DASHBOARD DESCRIPTION */}
<div className="px-4 py-5 sm:px-8 sm:py-10">

  {product.description?.trim() ? (
    <div
      className="si-shop-product-description"
      dangerouslySetInnerHTML={{
        __html: DOMPurify.sanitize(
          descriptionToHtml(product.description)
        ),
      }}
    />
  ) : (
    <p className="text-sm text-muted">
      Product description will be available soon.
    </p>
  )}

</div>

        </section>

        {/* RELATED PRODUCTS */}
        <RelatedProducts
          currentSlug={product.slug}
        />

      </div>
    </main>
  );
}
