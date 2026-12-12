// Shared API base URL.
// Development defaults to the local Express server.
// Production defaults to same-origin /api routes unless VITE_API_URL is configured.
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

const localDevOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;
export const API_URL = configuredApiUrl && !(import.meta.env.PROD && localDevOrigin.test(configuredApiUrl))
  ? configuredApiUrl.replace(/\/+$/, "")
  : import.meta.env.DEV
    ? "http://localhost:3001"
    : "";
