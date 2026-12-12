import { useState } from "react";
import { MessageCircle } from "lucide-react";

// FLOATING WHATSAPP BUTTON (every store page, bottom-right)
// Logo file: public/whatsapp-logo.png. If it is missing, a chat icon shows.
import { store } from "../lib/storeConfig";
const WHATSAPP_NUMBER = store.whatsapp;
const GREETING = "Hi SI Shop, I have a question.";
const LOGO_SRC = "/whatsapp-logo.png";

export default function WhatsAppButton() {
  const [logoMissing, setLogoMissing] = useState(false);
  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(GREETING)}`;

  if (!WHATSAPP_NUMBER) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Message us on WhatsApp"
      title="Message us on WhatsApp"
      className={`fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center overflow-hidden rounded-full shadow-[0_4px_16px_rgba(15,23,42,0.14)] ring-1 ring-slate-900/5 transition hover:scale-105 focus-visible:outline-offset-4 sm:bottom-24 sm:right-6 sm:h-16 sm:w-16 ${
        logoMissing ? "bg-[#25D366] text-white" : "bg-surface"
      }`}
    >
      {logoMissing ? (
        <MessageCircle size={28} strokeWidth={2.2} />
      ) : (
        <img
          src={LOGO_SRC}
          alt=""
          className="h-[66%] w-[66%] object-cover"
          onError={() => setLogoMissing(true)}
        />
      )}
    </a>
  );
}
