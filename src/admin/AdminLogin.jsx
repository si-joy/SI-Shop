import ThemeToggle from "../components/ThemeToggle";

import { useEffect, useState } from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import {
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Loader2,
  AlertCircle,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

export default function AdminLogin() {
  const navigate = useNavigate();

  const {
    user,
    isAdmin,
    loading,
    login,
    logout,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [error, setError] = useState("");

  // REDIRECT VERIFIED ADMIN
  useEffect(() => {
    if (!loading && user && isAdmin) {
      navigate("/admin", {
        replace: true,
      });
    }
  }, [loading, user, isAdmin, navigate]);

  // LOGIN
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (submitting) return;

    setError("");
    setSubmitting(true);

    try {
      await login(email, password);

      // AuthContext verifies admin permission.
      // The redirect happens only after verification.
    } catch (err) {
      setError(
        err.message ||
          "Login failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // LOGOUT NON-ADMIN USER
  const handleLogout = async () => {
    setError("");

    try {
      await logout();
    } catch (err) {
      setError(
        err.message ||
          "Unable to sign out."
      );
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>

      <div className="w-full max-w-md">

        {/* LOGO / BRAND */}
        <div className="mb-8 text-center">

          <Link
            to="/"
            className="inline-block text-3xl font-extrabold tracking-tight text-slate-900"
          >
            SI Shop
            <span className="text-indigo-600">.</span>
          </Link>

          <p className="mt-3 text-sm text-slate-500">
            Secure Administration Portal
          </p>

        </div>

        {/* LOGIN CARD */}
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/50">

          {/* CARD HEADER */}
          <div className="border-b border-slate-100 bg-gradient-to-r from-indigo-50 to-white px-7 py-8 text-center">

            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
              <LockKeyhole size={30} />
            </div>

            <h1 className="mt-5 text-2xl font-extrabold text-slate-900">
              Admin Login
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Sign in to manage your SI Shop store.
            </p>

          </div>

          <div className="px-7 py-8">

            {/* ERROR MESSAGE */}
            {error && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <span>{error}</span>
              </div>
            )}

            {/* VERIFY SESSION */}
            {loading ? (
              <div className="flex flex-col items-center py-12 text-indigo-600">
                <Loader2
                  size={30}
                  className="animate-spin"
                />

                <p className="mt-4 text-sm font-semibold">
                  Verifying admin access...
                </p>
              </div>
            ) : user && !isAdmin ? (

              /* UNAUTHORIZED USER */
              <div className="text-center">

                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <AlertCircle size={28} />
                </div>

                <h2 className="mt-4 text-lg font-extrabold text-slate-900">
                  Access Denied
                </h2>

                <p className="mt-3 text-sm leading-6 text-slate-500">
                  This account does not have permission
                  to access the SI Shop Admin Dashboard.
                </p>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-6 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-indigo-700"
                >
                  Sign Out
                </button>

              </div>
            ) : user && isAdmin ? (
              <div className="py-10 text-center text-sm font-semibold text-indigo-600">
                Redirecting to dashboard...
              </div>
            ) : (

              /* LOGIN FORM */
              <form
                onSubmit={handleSubmit}
                className="space-y-5"
              >

                {/* EMAIL */}
                <div>
                  <label
                    htmlFor="admin-email"
                    className="mb-2 block text-sm font-bold text-slate-700"
                  >
                    Email Address
                  </label>

                  <div className="relative">
                    <Mail
                      size={19}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      id="admin-email"
                      type="email"
                      value={email}
                      onChange={(event) =>
                        setEmail(event.target.value)
                      }
                      required
                      autoComplete="username"
                      placeholder="Enter admin email"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-12 pr-4 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                </div>

                {/* PASSWORD */}
                <div>
                  <label
                    htmlFor="admin-password"
                    className="mb-2 block text-sm font-bold text-slate-700"
                  >
                    Password
                  </label>

                  <div className="relative">

                    <LockKeyhole
                      size={19}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      id="admin-password"
                      type={
                        showPassword
                          ? "text"
                          : "password"
                      }
                      value={password}
                      onChange={(event) =>
                        setPassword(event.target.value)
                      }
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-12 pr-12 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                    />

                    <button
                      type="button"
                      aria-label={
                        showPassword
                          ? "Hide password"
                          : "Show password"
                      }
                      onClick={() =>
                        setShowPassword(
                          (previous) => !previous
                        )
                      }
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-indigo-600"
                    >
                      {showPassword ? (
                        <EyeOff size={19} />
                      ) : (
                        <Eye size={19} />
                      )}
                    </button>

                  </div>
                </div>

                {/* LOGIN BUTTON */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2
                        size={19}
                        className="animate-spin"
                      />
                      Signing In...
                    </>
                  ) : (
                    <>
                      Sign In to Dashboard
                      <ArrowRight size={19} />
                    </>
                  )}
                </button>

              </form>
            )}

          </div>

          {/* CARD FOOTER */}
          <div className="flex items-center justify-center gap-2 border-t border-slate-100 bg-slate-50 px-6 py-5 text-xs text-slate-500">
            <ShieldCheck
              size={16}
              className="text-indigo-600"
            />
            Protected by SI Shop Secure Authentication
          </div>

        </div>

        {/* BACK TO STORE */}
        <div className="mt-7 text-center">
          <Link
            to="/"
            className="text-sm font-semibold text-slate-500 transition hover:text-indigo-600"
          >
            ← Back to SI Shop Store
          </Link>
        </div>

      </div>

    </main>
  );
}
