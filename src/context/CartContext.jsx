import { trackMeta } from "../lib/metaPixel";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(() => {
    try {
      const savedCart = localStorage.getItem("si-shop-cart");
      const parsed = savedCart ? JSON.parse(savedCart) : [];

      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const openTimerRef = useRef(null);

  // Save cart automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        "si-shop-cart",
        JSON.stringify(cartItems)
      );
    } catch (error) {
      console.error("Unable to save cart:", error);
    }
  }, [cartItems]);

  // Clear pending timer when component unmounts
  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) {
        clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  // ADD TO CART
  // openDrawer = false for Buy Now
  const addToCart = (product, quantity = 1, openDrawer = true) => {
    const amount = Number(quantity);

    if (
      !product?.slug ||
      !Number.isSafeInteger(amount) ||
      amount < 1
    ) {
      return;
    }

    trackMeta("AddToCart", {
      content_ids: [String(product.id ?? product.slug)],
      content_name: product.name,
      value: Number(product.price || 0) * amount,
      num_items: amount,
    });

    setCartItems((previousItems) => {
      const existing = previousItems.find(
        (item) => item.slug === product.slug
      );

      if (existing) {
        return previousItems.map((item) =>
          item.slug === product.slug
            ? {
                ...item,
                quantity: item.quantity + amount,
              }
            : item
        );
      }

      return [
        ...previousItems,
        {
          id: product.id,
          name: product.name,
          slug: product.slug,
          image: product.image,
          price: product.price,
          quantity: amount,
        },
      ];
    });

    // Cancel any pending drawer-opening timer
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }

    // Open drawer only for normal Add to Cart
    if (openDrawer) {
      openTimerRef.current = setTimeout(() => {
        setIsCartOpen(true);
        openTimerRef.current = null;
      }, 550);
    }
  };

  // UPDATE QUANTITY
  const updateQuantity = (slug, quantity) => {
    const amount = Number(quantity);

    if (!Number.isSafeInteger(amount)) return;

    if (amount <= 0) {
      removeFromCart(slug);
      return;
    }

    setCartItems((items) =>
      items.map((item) =>
        item.slug === slug
          ? { ...item, quantity: amount }
          : item
      )
    );
  };

  // REMOVE PRODUCT
  const removeFromCart = (slug) => {
    setCartItems((items) =>
      items.filter((item) => item.slug !== slug)
    );
  };

  // CLEAR CART AFTER A SUCCESSFUL CUSTOMER ORDER
  const clearCart = () => {
    setCartItems([]);
    setIsCartOpen(false);
  };

  // CART TOTALS
  const cartCount = cartItems.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const cartSubtotal = cartItems.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        cartItems,
        cartCount,
        cartSubtotal,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      "useCart must be used inside CartProvider"
    );
  }

  return context;
}
