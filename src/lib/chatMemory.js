import { updateShopContact } from "../../shared/shop-contact.js";
const key = "si-shop.chat.v1";
export const maxMessages = 60;

export function readChat() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.messages) && saved.messages.every(m => typeof m?.text === "string" && (!m.items || Array.isArray(m.items)))) {
      return { ...saved, messages: saved.messages.slice(-maxMessages).map(m => m.user ? m : { ...m, text: updateShopContact(m.text) }) };
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
  return { messages: [], previousSlug: "" };
}

export function saveChat(messages, language, previousSlug) {
  try {
    localStorage.setItem(key, JSON.stringify({ messages: messages.slice(-maxMessages), language, previousSlug }));
  } catch { /* The current conversation still works without local storage. */ }
}

export function chatHistory(messages) {
  return messages.slice(-maxMessages).map(m => {
    const products = m.items?.map(item => item.name).join(", ");
    return { user: Boolean(m.user), text: [m.text.slice(0, 300), products].filter(Boolean).join("\n").slice(0, 360) };
  });
}
