
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useAuth } from "./AuthContext";

const AdminDataContext = createContext(null);

import { API_URL } from "../lib/api";

const ORDERS_KEY = "si-shop_admin_orders_v1";

// FORMAT MONEY
export const formatMoney = (value) =>
  `৳${Number(value || 0).toLocaleString("en-BD")}`;

// CREATE ID
export function createId() {
  return crypto.randomUUID();
}

// READ OLD DEMO ORDERS
function readArray(key) {
  try {
    const value = JSON.parse(
      localStorage.getItem(key) || "[]"
    );

    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

// MAP DATABASE PRODUCT
function mapProduct(row) {
  return {
    id: row.id,
    name: row.name || "",
    category: row.category || "",
    slug: row.slug || "",
    price: Number(row.price || 0),
    regularPrice: Number(
      row.regular_price ?? row.price ?? 0
    ),
    stock: Number(row.stock || 0),
    costPrice: Number(row.cost_price || 0),
    lowStockThreshold: Number(row.low_stock_threshold ?? 5),
    shortDescription: row.short_description || "",
    description: row.description || "",
    image: row.image_url || "",
    images: Array.isArray(row.gallery_urls)
      ? row.gallery_urls
      : [],
    isActive: Boolean(row.is_active),
    isFeatured: Boolean(row.is_featured),
    isBestSeller: Boolean(row.is_best_seller),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// SECURE NEON BACKEND REQUEST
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
      "SI Shop Backend is offline. Start node server/index.js."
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

// PREVENT UNSUPPORTED IMAGE UPLOADS

function rejectDataImages(product) {
  const base64Pattern =
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i;

  if (
    typeof product.image === "string" &&
    base64Pattern.test(product.image)
  ) {
    throw new Error(
      "Main product image is still Base64. Please upload it again to Cloudinary."
    );
  }

  if (
    Array.isArray(product.images) &&
    product.images.some(
      (image) =>
        typeof image === "string" &&
        base64Pattern.test(image)
    )
  ) {
    throw new Error(
      "A gallery image is still Base64. Please upload it again to Cloudinary."
    );
  }

  if (
    /src\s*=\s*["']data:image\//i.test(
      product.description || ""
    )
  ) {
    throw new Error(
      "Your product description contains an embedded Base64 image. Remove it and upload the image through Cloudinary."
    );
  }
}


// PREPARE PRODUCT FOR NEON
function prepareProduct(product) {
  rejectDataImages(product);

  return {
    name: String(product.name || "").trim(),
    category: String(product.category || "").trim(),
    slug: String(product.slug || "").trim(),

    price: Number(product.price ?? 0),

    regular_price: Number(
      product.regularPrice ??
        product.price ??
        0
    ),

    stock: Number(product.stock ?? 0),

    // Empty = keep the value already saved
    cost_price:
      product.costPrice === "" || product.costPrice == null
        ? null
        : Number(product.costPrice),

    low_stock_threshold:
      product.lowStockThreshold === "" || product.lowStockThreshold == null
        ? null
        : Number(product.lowStockThreshold),

    short_description: String(
      product.shortDescription || ""
    ),

    description: String(
      product.description || ""
    ),

    image_url: String(product.image || ""),

    gallery_urls: Array.isArray(product.images)
      ? product.images.slice(0, 4)
      : [],

    is_active: Boolean(product.isActive),
    is_featured: Boolean(product.isFeatured),
    is_best_seller: Boolean(
      product.isBestSeller
    ),
  };
}

// ADMIN DATA PROVIDER
export function AdminDataProvider({ children }) {
  const {
    isAdmin,
    loading: authLoading,
  } = useAuth();

  const [products, setProducts] = useState([]);

  // Demo orders until real Neon orders are connected
  const [orders, setOrders] = useState(() =>
    readArray(ORDERS_KEY)
  );

  const [productsLoading, setProductsLoading] =
    useState(true);

  const [productsError, setProductsError] =
    useState("");

  const [storageError, setStorageError] =
    useState("");

  // LOAD PRODUCTS FROM NEON
  const fetchProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError("");

    try {
      const data = await adminRequest(
  isAdmin
    ? "/api/admin/products"
    : "/api/store/products"
);

      const result = (
        data.products || []
      ).map(mapProduct);

      setProducts(result);

      return result;
    } catch (error) {
      setProductsError(
        error.message || "Unable to load products"
      );

      throw error;
    } finally {
      setProductsLoading(false);
    }
  }, [isAdmin]);

  
  
// FETCH PRODUCTS FOR ADMIN AND PUBLIC CUSTOMERS
useEffect(() => {
  if (authLoading) return;

  fetchProducts().catch((error) => {
    console.error(
      "Unable to load products:",
      error
    );
  });
}, [authLoading, fetchProducts]);

  // KEEP OLD DEMO ORDERS TEMPORARILY
  useEffect(() => {
    try {
      localStorage.setItem(
        ORDERS_KEY,
        JSON.stringify(orders)
      );

      setStorageError("");
    } catch {
      setStorageError(
        "Browser storage is full. Demo orders may not be saved."
      );
    }
  }, [orders]);

  // ADD PRODUCT TO NEON
  const addProduct = async (product) => {
    const data = await adminRequest(
      "/api/admin/products",
      {
        method: "POST",
        body: JSON.stringify(
          prepareProduct(product)
        ),
      }
    );

    setProducts((previous) => [
      mapProduct(data.product),
      ...previous,
    ]);

    return data.product.id;
  };

  // UPDATE PRODUCT IN NEON
  const updateProduct = async (id, updates) => {
    const current = products.find(
      (product) =>
        String(product.id) === String(id)
    );

    if (!current) {
      throw new Error("Product not found.");
    }

    const data = await adminRequest(
      `/api/admin/products/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: JSON.stringify(
          prepareProduct({
            ...current,
            ...updates,
          })
        ),
      }
    );

    setProducts((previous) =>
      previous.map((product) =>
        String(product.id) === String(id)
          ? mapProduct(data.product)
          : product
      )
    );

    return data.product.id;
  };

  // DELETE PRODUCT FROM NEON
  const deleteProduct = async (id) => {
    await adminRequest(
      `/api/admin/products/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
      }
    );

    setProducts((previous) =>
      previous.filter(
        (product) =>
          String(product.id) !== String(id)
      )
    );

    return true;
  };

  // TEMPORARY DEMO ORDER FUNCTIONS
  const addOrder = (order) => {
    const id = createId();

    setOrders((previous) => [
      {
        ...order,
        id,
        status: order.status || "pending",
        createdAt: new Date().toISOString(),
      },
      ...previous,
    ]);

    return id;
  };

  const updateOrder = (id, updates) => {
    setOrders((previous) =>
      previous.map((order) =>
        String(order.id) === String(id)
          ? { ...order, ...updates }
          : order
      )
    );
  };

  const clearDemoData = () => {
    setOrders([]);
  };

  const api = useMemo(
    () => ({
      products,
      orders,

      productsLoading,
      productsError,
      storageError,

      fetchProducts,
      addProduct,
      updateProduct,
      deleteProduct,

      addOrder,
      updateOrder,
      clearDemoData,
    }),
    [
      products,
      orders,
      productsLoading,
      productsError,
      storageError,
      fetchProducts,
    ]
  );

  return (
    <AdminDataContext.Provider value={api}>
      {children}
    </AdminDataContext.Provider>
  );
}

// USE ADMIN DATA
export function useAdminData() {
  const context = useContext(AdminDataContext);

  if (!context) {
    throw new Error(
      "useAdminData must be used inside AdminDataProvider"
    );
  }

  return context;
}
