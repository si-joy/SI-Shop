import { shopPhone } from "../../shared/shop-contact";
// Public SI Shop contact details. Set VITE_STORE_* in .env.local.
const clean = (value) => String(value || "").trim();
export const store = {
  name: "SI Shop",
  phone: clean(import.meta.env.VITE_STORE_PHONE) || shopPhone,
  email: clean(import.meta.env.VITE_STORE_EMAIL),
  address: clean(import.meta.env.VITE_STORE_ADDRESS),
  facebook: clean(import.meta.env.VITE_STORE_FACEBOOK),
  whatsapp: (clean(import.meta.env.VITE_STORE_WHATSAPP) || shopPhone).replace(/\D/g, ""),
};
export const whatsappUrl = store.whatsapp ? `https://wa.me/${store.whatsapp}` : "";
