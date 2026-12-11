import { imageSrcSet, optimizeImage } from "../lib/image";

import { ShoppingCart } from "lucide-react";
import { Link } from "react-router-dom";

// Calculate discount percentage
const getDiscountPercent = (product) => {
  if (
    !product?.regularPrice ||
    product.regularPrice <= product.price
  ) {
    return 0;
  }

  return Math.round(
    ((product.regularPrice - product.price) /
      product.regularPrice) *
      100
  );
};

export default function ProductCard({ product, onAddToCart }) {
  const {
    name,
    image,
    price,
    regularPrice,
    slug,
    stock,
    isBestSeller,
  } = product;

  const available = stock > 0;
  const discountPercent = getDiscountPercent(product);

  // ADD TO CART WITH FLYING ANIMATION
  const handleAddToCart = (event) => {
    if (!available) return;

    const productImage = event.currentTarget
      .closest("article")
      ?.querySelector("img");

    const cartButton = document.getElementById(
      "navbar-cart"
    );

    // Keep Add to Cart working without animation
    if (!productImage || !cartButton) {
      onAddToCart?.(product);
      return;
    }

    const startRect = productImage.getBoundingClientRect();
    const endRect = cartButton.getBoundingClientRect();

    // Add product to cart
    onAddToCart?.(product);

    // Start flying animation
    window.dispatchEvent(
      new CustomEvent("si-shop:fly-to-cart", {
        detail: {
          image,
          startRect,
          endRect,
        },
      })
    );
  };

  return (
    <article className="si-product-card group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition sm:rounded-2xl hover:border-slate-300">

      {/* PRODUCT IMAGE */}
      <Link
        to={`/product/${slug}`}
        className="relative block aspect-square w-full overflow-hidden bg-mist"
      >
        <img
          src={optimizeImage(image, 420)}
          srcSet={imageSrcSet(image, 420)}
          decoding="async"
          alt={name}
          loading="lazy"
          className={`absolute inset-0 block h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${
            available ? "" : "opacity-60 grayscale-[40%]"
          }`}
        />

        {/* DISCOUNT */}
        {discountPercent > 0 && (
          <span className="si-shop-price absolute left-2 top-2 z-10 rounded-lg bg-glow px-2 py-1 text-[11px] font-bold text-white sm:left-3 sm:top-3 sm:text-xs">
            {discountPercent}% off
          </span>
        )}

        {/* BEST SELLER */}
        {isBestSeller && available && (
          <span className="absolute right-2 top-2 z-10 rounded-lg bg-night/85 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur sm:right-3 sm:top-3 sm:text-xs">
            Best seller
          </span>
        )}

        {!available && (
          <span className="absolute inset-x-0 bottom-0 z-10 bg-night/80 py-1.5 text-center text-xs font-semibold text-white">
            Out of stock
          </span>
        )}
      </Link>

      {/* PRODUCT INFORMATION */}
      <div className="flex flex-1 flex-col p-3 sm:p-4">

        <Link to={`/product/${slug}`}>
          <h3 className="line-clamp-2 min-h-9 text-[13px] font-semibold leading-[18px] text-ink hover:text-night-soft sm:min-h-10 sm:text-[15px] sm:leading-5">
            {name}
          </h3>
        </Link>

        {/* PRICE */}
        <div className="mt-auto flex flex-wrap items-baseline gap-x-1.5 pt-2">
          <span className="si-shop-price text-base font-bold leading-6 text-ink sm:text-xl">
            ৳{Number(price).toLocaleString("en-BD")}
          </span>

          {regularPrice > price && (
            <span className="si-shop-price text-[11px] text-slate-400 line-through sm:text-sm">
              ৳{Number(regularPrice).toLocaleString("en-BD")}
            </span>
          )}
        </div>

        {/* ADD TO CART (phones) */}
        <button
          type="button"
          disabled={!available}
          onClick={handleAddToCart}
          className="si-shop-cta mt-2 flex h-9 w-full items-center justify-center rounded-lg text-[13px] font-semibold transition disabled:cursor-not-allowed sm:hidden"
        >
          {available ? "Add to cart" : "Out of stock"}
        </button>

        {/* BUTTONS (tablet and desktop) */}
        <div className="mt-3 hidden grid-cols-[auto_1fr] gap-2 sm:grid">
          <Link
            to={`/product/${slug}`}
            className="flex h-10 items-center justify-center rounded-xl border border-slate-200 px-2 text-sm font-semibold text-slate-800 transition hover:border-indigo-600 hover:text-indigo-700"
          >
            Details
          </Link>

          <button
            type="button"
            disabled={!available}
            onClick={handleAddToCart}
            className="si-shop-cta flex h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition disabled:cursor-not-allowed"
          >
            <ShoppingCart size={16} className="hidden shrink-0 lg:block" />
            {available ? "Add to cart" : "Out of stock"}
          </button>
        </div>
      </div>
    </article>
  );
}
