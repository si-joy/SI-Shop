import { API_URL } from "./api";

// SHARED ADMIN API REQUEST (sends the admin session cookie)
export async function adminRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error("Cannot connect to SI Shop Backend.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.success) {
    const error = new Error(data?.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return data;
}

export function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString("en-BD", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";
}

export function formatDateTime(value) {
  return value
    ? new Date(value).toLocaleString("en-BD", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
}
