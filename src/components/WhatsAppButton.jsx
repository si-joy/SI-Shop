import { store } from "../lib/storeConfig";
const WHATSAPP_NUMBER = store.whatsapp;
const GREETING = "Hi SI Shop, I have a question.";


export default function WhatsAppButton() {

  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(GREETING)}`;

  if (!WHATSAPP_NUMBER) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Message us on WhatsApp"
      title="Message us on WhatsApp"
      className="fixed bottom-20 right-4 z-40 grid size-14 place-items-center rounded-full bg-[#128c55] text-white shadow-lg transition-colors hover:bg-[#107a4a] focus-visible:outline-offset-4 sm:bottom-24 sm:right-6"
    >
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none">
        <path d="M20.9 11.8a8.9 8.9 0 0 1-13.2 7.8L3 20.9l1.3-4.6a8.9 8.9 0 1 1 16.6-4.5Z"
          stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path fill="currentColor" d="M8.4 7.2c-.4 0-1.3.7-1.3 2.1 0 1.3.9 2.7 2.5 4.3 1.7 1.6 3.6 2.8 5.1 2.8 1.2 0 2.2-.9 2.2-1.8 0-.3-.2-.5-.5-.6l-1.8-.9c-.3-.1-.5-.1-.7.2l-.7.9c-.2.2-.4.2-.7.1a8 8 0 0 1-3.1-2.8c-.2-.3-.1-.5.1-.7l.6-.7c.2-.2.2-.4.1-.7l-.8-1.8c-.1-.3-.3-.4-.6-.4Z" />
      </svg>
    </a>
  );
}
