import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";

import InvoiceView from "../components/InvoiceView";
import { API_URL } from "../lib/api";

// CUSTOMER INVOICE
// Only the browser that placed the order can open it (secure session).
export default function CustomerInvoice() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/store/orders/${encodeURIComponent(id)}`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then((response) => response.json().then((json) => ({ response, json })))
      .then(({ response, json }) => {
        if (!response.ok || !json?.success) {
          throw new Error(json?.message || "Invoice not found.");
        }
        setData(json);
      })
      .catch((err) => setError(err.message || "Invoice not found."));
  }, [id]);

  if (error) {
    return (
      <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <p className="font-semibold text-slate-700">{error}</p>
        <p className="mt-2 text-sm text-slate-500">
          The invoice can only be viewed from the device the order was placed on.
        </p>
        <Link to="/" className="mt-5 font-bold text-indigo-600">
          Back to Home
        </Link>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 size={32} className="animate-spin text-indigo-600" />
      </main>
    );
  }

  return <InvoiceView order={data.order} items={data.items || []} backTo="/shop" backLabel="Continue Shopping" />;
}
