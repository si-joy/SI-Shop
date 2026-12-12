
import {
  BrowserRouter,
  Link,
  Routes,
  Route,
  Outlet,
  Navigate,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { initMetaPixel, trackMeta } from "./lib/metaPixel";

import { AdminDataProvider } from "./context/AdminDataContext";

import {
  AuthProvider,
  useAuth,
} from "./context/AuthContext";

// STOREFRONT COMPONENTS
import Navbar from "./components/Navbar";
import HeroSlider from "./components/HeroSlider";
import FeaturedProducts from "./components/FeaturedProducts";
import OurProducts from "./components/OurProducts";
import OrderHelp from "./components/OrderHelp";
import Footer from "./components/Footer";

import CartDrawer from "./components/CartDrawer";
import ShopChat from "./components/ShopChat";
const ChatbotTraining = lazy(() => import("./admin/ChatbotTraining"));
import WhatsAppButton from "./components/WhatsAppButton";
import FlyingCart from "./components/FlyingCart";

// STOREFRONT PAGES
import Shop from "./pages/Shop";
const Checkout = lazy(() => import("./pages/Checkout"));
import Account from "./pages/Account";
import ProductDetails from "./pages/ProductDetails";
import About from "./pages/About";
import CustomerInvoice from "./pages/CustomerInvoice";

// ADMIN PAGES
const AdminLogin = lazy(() => import("./admin/AdminLogin"));
const AdminLayout = lazy(() => import("./admin/AdminLayout"));
const Dashboard = lazy(() => import("./admin/Dashboard"));
const Products = lazy(() => import("./admin/Products"));
const ProductForm = lazy(() => import("./admin/ProductForm"));
const Orders = lazy(() => import("./admin/Orders"));
const OrderDetails = lazy(() => import("./admin/OrderDetails"));
const OrderInvoice = lazy(() => import("./admin/OrderInvoice"));
const Settings = lazy(() => import("./admin/Settings"));
const Inventory = lazy(() => import("./admin/Inventory"));
const Purchases = lazy(() => import("./admin/Purchases"));
const Suppliers = lazy(() => import("./admin/Suppliers"));
const Expenses = lazy(() => import("./admin/Expenses"));
const Reports = lazy(() => import("./admin/Reports"));
const Customers = lazy(() => import("./admin/Customers"));
const ThankYouCards = lazy(() => import("./admin/ThankYouCards"));
const NewOrder = lazy(() => import("./admin/NewOrder"));
const Loans = lazy(() => import("./admin/Loans"));

// HOMEPAGE
function Home() {
  return (
    <main className="min-h-screen">
      <HeroSlider />
      <FeaturedProducts />
      <OurProducts />
      <OrderHelp />
      {/* CustomerReviews shows demo reviews — add real customer reviews before showing it again */}
    </main>
  );
}

function PageNotFound() {
  return (
    <main className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-start justify-center px-6 py-16">
      <h1 className="text-3xl font-bold text-foreground sm:text-4xl">Page not found</h1>
      <p className="mt-3 text-secondary">Check the address or continue browsing SI Shop.</p>
      <Link to="/shop" className="si-shop-cta mt-6 rounded-lg px-5 py-3 font-semibold">Browse products</Link>
    </main>
  );
}

// CUSTOMER STOREFRONT LAYOUT
// Open every new page at the top. Back/forward (POP) keeps the browser's
// own scroll position.
function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (navigationType !== "POP") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [pathname, navigationType]);

  return null;
}

// Meta Pixel PageView on every storefront page
function MetaPageViews() {
  const location = useLocation();

  useEffect(() => {
    initMetaPixel();
  }, []);

  useEffect(() => {
    trackMeta("PageView");
  }, [location.pathname]);

  return null;
}

function StoreLayout() {
  return (
    <div className="si-shop-site-bg">
      <MetaPageViews />
      <a href="#store-content" className="sr-only z-[60] rounded-lg bg-surface px-4 py-3 text-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <Navbar />

      <div id="store-content" tabIndex={-1}>
        <Outlet />
      </div>

      <Footer />

      <CartDrawer />
      <FlyingCart />
      <ShopChat />
      <WhatsAppButton />
    </div>
  );
}

// ADMIN ROUTE PROTECTION
function ProtectedAdminRoute() {
  const {
    user,
    isAdmin,
    loading,
  } = useAuth();

  // Wait until login and permission check finishes
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="text-center">

          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-indigo-100 border-t-blue-600" />

          <p className="mt-5 text-sm font-semibold text-secondary">
            Verifying admin access...
          </p>

        </div>
      </main>
    );
  }

  // Not logged in: redirect to login
  if (!user) {
    return (
      <Navigate
        to="/admin/login"
        replace
      />
    );
  }

  // Logged in but not authorized as admin
  if (!isAdmin) {
    return (
      <Navigate
        to="/admin/login"
        replace
      />
    );
  }

  // Authorized admin
  return <Outlet />;
}

// MAIN APP
export default function App() {
  return (
    <BrowserRouter>

      <ScrollToTop />

      <AuthProvider>

        <AdminDataProvider>

          <Suspense fallback={<p role="status" className="p-6 text-secondary">Loading page…</p>}>
          <Routes>

            {/* CUSTOMER WEBSITE */}
            <Route element={<StoreLayout />}>

              <Route
                path="/"
                element={<Home />}
              />

              <Route
                path="/shop"
                element={<Shop />}
              />

              <Route
                path="/checkout"
                element={<Checkout />}
              />

              <Route
                path="/about"
                element={<About />}
              />

              <Route
                path="/product/:slug"
                element={<ProductDetails />}
              />

              {/* old links that used /products/... */}
              <Route
                path="/products/:slug"
                element={<ProductDetails />}
              />

              <Route
                path="/account"
                element={<Account />}
              />

              <Route path="*" element={<PageNotFound />} />

            </Route>

            {/* CUSTOMER INVOICE (printable, no navbar) */}
            <Route
              path="/order/:id/invoice"
              element={<CustomerInvoice />}
            />

            {/* PUBLIC ADMIN LOGIN PAGE */}
            <Route
              path="/admin/login"
              element={<AdminLogin />}
            />

            {/* PROTECTED ADMIN DASHBOARD */}
            <Route element={<ProtectedAdminRoute />}>

              {/* PRINTABLE THANK YOU CARDS (no sidebar) */}
              <Route
                path="/admin/cards"
                element={<ThankYouCards />}
              />

              {/* PRINTABLE INVOICE (no sidebar) */}
              <Route
                path="/admin/orders/:id/invoice"
                element={<OrderInvoice />}
              />

              <Route
                path="/admin"
                element={<AdminLayout />}
              >

                <Route
                  index
                  element={<Dashboard />}
                />

                <Route
                  path="products"
                  element={<Products />}
                />

                <Route
                  path="products/new"
                  element={<ProductForm />}
                />

                <Route
                  path="products/:id/edit"
                  element={<ProductForm />}
                />

                <Route
                  path="orders"
                  element={<Orders />}
                />

                <Route
                  path="orders/new"
                  element={<NewOrder />}
                />

                <Route
                  path="orders/:id"
                  element={<OrderDetails />}
                />

                <Route
                  path="customers"
                  element={<Customers />}
                />

                <Route
                  path="inventory"
                  element={<Inventory />}
                />

                <Route
                  path="purchases"
                  element={<Purchases />}
                />

                <Route
                  path="suppliers"
                  element={<Suppliers />}
                />

                <Route
                  path="expenses"
                  element={<Expenses />}
                />

                <Route
                  path="reports"
                  element={<Reports />}
                />

                <Route
                  path="loans"
                  element={<Loans />}
                />

                <Route
                  path="loans/:id"
                  element={<Loans />}
                />

                <Route
                  path="chatbot" element={<ChatbotTraining />} />
                <Route path="settings"
                  element={<Settings />}
                />

              </Route>

            </Route>

          </Routes>
          </Suspense>

        </AdminDataProvider>

      </AuthProvider>

    </BrowserRouter>
  );
}
