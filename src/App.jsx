
import {
  BrowserRouter,
  Routes,
  Route,
  Outlet,
  Navigate,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { useEffect } from "react";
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
import WhatsAppButton from "./components/WhatsAppButton";
import FlyingCart from "./components/FlyingCart";

// STOREFRONT PAGES
import Shop from "./pages/Shop";
import Checkout from "./pages/Checkout";
import Account from "./pages/Account";
import ProductDetails from "./pages/ProductDetails";
import About from "./pages/About";
import CustomerInvoice from "./pages/CustomerInvoice";

// ADMIN PAGES
import AdminLogin from "./admin/AdminLogin";
import AdminLayout from "./admin/AdminLayout";
import Dashboard from "./admin/Dashboard";
import Products from "./admin/Products";
import ProductForm from "./admin/ProductForm";
import Orders from "./admin/Orders";
import OrderDetails from "./admin/OrderDetails";
import OrderInvoice from "./admin/OrderInvoice";
import Settings from "./admin/Settings";
import Inventory from "./admin/Inventory";
import Purchases from "./admin/Purchases";
import Suppliers from "./admin/Suppliers";
import Expenses from "./admin/Expenses";
import Reports from "./admin/Reports";
import Customers from "./admin/Customers";
import ThankYouCards from "./admin/ThankYouCards";
import NewOrder from "./admin/NewOrder";
import Loans from "./admin/Loans";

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
      <Navbar />

      <Outlet />

      <Footer />

      <CartDrawer />
      <FlyingCart />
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
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="text-center">

          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-indigo-100 border-t-blue-600" />

          <p className="mt-5 text-sm font-semibold text-slate-600">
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
                  path="settings"
                  element={<Settings />}
                />

              </Route>

            </Route>

          </Routes>

        </AdminDataProvider>

      </AuthProvider>

    </BrowserRouter>
  );
}
