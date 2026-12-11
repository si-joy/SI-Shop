import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";

import InvoiceView from "../components/InvoiceView";
import { adminRequest } from "../lib/adminApi";

// ADMIN PRINTABLE INVOICE
export default function OrderInvoice() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    adminRequest(`/api/admin/orders/${encodeURIComponent(id)}`)
      .then(setData)
      .catch((err) => setError(err.message || "Unable to load invoice."));
  }, [id]);

  if (error) {
    return (
      <main className="p-10 text-center">
        <p className="font-semibold text-red-600">{error}</p>
        <Link to="/admin/orders" className="mt-4 inline-block text-indigo-600">
          Back to Orders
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

  return (
    <InvoiceView
      order={data.order}
      items={data.items || []}
      backTo={`/admin/orders/${data.order.id}`}
      backLabel="Back to Order"
    />
  );
}
