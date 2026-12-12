import { imageSrcSet, optimizeImage } from "../lib/image";

import Dialog from "./Dialog";
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
} from "lucide-react";
import { useCart } from "../context/CartContext";

export default function CartDrawer() {
  const {
    cartItems,
    cartSubtotal,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    removeFromCart,
  } = useCart();

  if (!isCartOpen) return null;

  return (
    <Dialog
      onDismiss={() => setIsCartOpen(false)}
      aria-labelledby="cart-title"
      className="si-overlay si-cart-panel fixed inset-y-0 right-0 left-auto m-0 flex h-dvh w-full max-w-md flex-col"
    >
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5 sm:px-6 sm:py-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand">
              Your Cart
            </p>

            <h2 id="cart-title" className="mt-0.5 text-lg font-extrabold text-foreground sm:mt-1 sm:text-xl">
              Shopping Cart
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close cart"
            className="rounded-full bg-subtle p-2 text-secondary transition hover:bg-hover"
          >
            <X size={20} />
          </button>
        </div>

        {/* CART ITEMS */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:space-y-5 sm:px-6 sm:py-6">
          {cartItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">

              <div className="mb-5 rounded-full bg-hover p-6 text-brand">
                <ShoppingBag size={35} />
              </div>

              <h3 className="text-xl font-bold text-foreground">
                Your cart is empty
              </h3>

              <p className="mt-2 text-sm text-muted">
                Discover our products and start shopping.
              </p>

              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="mt-6 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white transition hover:bg-action"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            cartItems.map((item) => (
              <div
                key={item.slug}
                className="flex gap-3 border-b border-line pb-3.5 sm:gap-4 sm:pb-5"
              >
                {/* IMAGE */}
                <img
                  src={optimizeImage(item.image, 120)}
                  srcSet={imageSrcSet(item.image, 120)}
                  loading="lazy"
                  decoding="async"
                  alt={item.name}
                  className="h-20 w-20 shrink-0 rounded-xl bg-background object-cover sm:h-24 sm:w-24"
                />

                {/* DETAILS */}
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-2 text-sm font-bold text-foreground">
                    {item.name}
                  </h3>

                  <p className="mt-1 text-sm font-extrabold text-brand sm:mt-2">
                    ৳{item.price}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-2 sm:mt-3">

                    {/* QUANTITY */}
                    <div className="flex items-center rounded-lg border border-line">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(
                            item.slug,
                            item.quantity - 1
                          )
                        }
                        aria-label={`Decrease quantity of ${item.name}`}
                        className="p-1.5 text-secondary hover:text-brand sm:p-2"
                      >
                        <Minus size={14} />
                      </button>

                      <span className="min-w-8 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(
                            item.slug,
                            item.quantity + 1
                          )
                        }
                        aria-label={`Increase quantity of ${item.name}`}
                        className="p-1.5 text-secondary hover:text-brand sm:p-2"
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    {/* REMOVE */}
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.slug)}
                      aria-label={`Remove ${item.name}`}
                      className="rounded-lg p-2 text-red-500 transition hover:bg-danger-soft"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* FOOTER */}
        {cartItems.length > 0 && (
          <div className="border-t border-line bg-surface px-4 py-3.5 sm:px-6 sm:py-5">

            <div className="mb-2 flex items-center justify-between sm:mb-4">
              <span className="text-sm font-medium text-muted">
                Subtotal
              </span>

              <strong className="text-lg font-extrabold text-foreground sm:text-xl">
                ৳{cartSubtotal.toLocaleString("en-BD")}
              </strong>
            </div>

            <p className="mb-3 text-xs text-muted sm:mb-4">
              Delivery charge will be calculated at checkout.
            </p>

            <a
              href="/checkout"
              onClick={() => setIsCartOpen(false)}
              className="si-shop-cta flex w-full items-center justify-center gap-3 rounded-xl px-5 py-3 text-base font-semibold transition sm:py-3.5"
            >
              Proceed to checkout
              <ArrowRight size={18} />
            </a>

            <button
              type="button"
              onClick={() => setIsCartOpen(false)}
              className="mt-1.5 w-full py-2 text-sm font-semibold text-secondary hover:text-foreground sm:mt-3"
            >
              Continue Shopping
            </button>
          </div>
        )}
      </Dialog>
  );
}
