import { useEffect, useRef, useState } from "react";
import { Bot, ImageIcon, Phone, Send, X } from "lucide-react";
import { shopPhone, shopWhatsApp } from "../../shared/shop-contact";
import { Link } from "react-router-dom";
import { optimizeImage } from "../lib/image";
import Dialog from "./Dialog";
import { API_URL } from "../lib/api";
import { readChat, saveChat, chatHistory } from "../lib/chatMemory";
import { formatMoney } from "../context/AdminDataContext";

export default function ShopChat() {
  const [open, setOpen] = useState(false);
  const [saved] = useState(readChat);
  const [messages, setMessages] = useState(saved.messages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [previousSlug, setPreviousSlug] = useState(saved.previousSlug || "");
  const [language, setLanguage] = useState(saved.language);
  useEffect(() => {
    saveChat(messages, language, previousSlug);
  }, [messages, language, previousSlug]);
  const log = useRef(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open, busy]);

  async function ask(question) {
    question = question.trim();
    if (!question || busy) return;
    setInput("");
    setBusy(true);
    setMessages(m => [...m, { user: true, text: question }]);
    try {
      const res = await fetch(API_URL + "/api/store/chatbot", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, language, previousSlug, history: chatHistory(messages) }),
      });
      if (!res.ok) throw new Error();
      const { reply, language: preferred } = await res.json();
      setLanguage(preferred);
      setPreviousSlug(reply.slug || (reply.items?.length ? "" : previousSlug));
      setMessages(m => [...m, reply]);
    } catch {
      setMessages(m => [...m, { text: "Shop information is unavailable. Please try again." }]);
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" aria-label="Open shop chat" onClick={() => setOpen(true)} className="fixed bottom-4 right-4 z-40 grid size-14 place-items-center rounded-full bg-action text-white shadow-lg sm:bottom-6 sm:right-6"><Bot /></button>
    {open && <Dialog aria-labelledby="shop-chat-title" onDismiss={() => setOpen(false)} className="fixed inset-auto bottom-3 right-3 m-0 w-[min(24rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-surface p-0 text-foreground shadow-xl">
      <div className="flex h-[min(30rem,80dvh)] flex-col">
        <header className="flex items-center justify-between border-b border-line px-4 py-3"><h2 id="shop-chat-title" className="font-bold">SI Shop Assistant</h2><button aria-label="Close chat" onClick={() => setOpen(false)}><X size={20} /></button></header>
        <div ref={log} role="log" className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
          <p>Hi! What can I help you find today?</p>
          {!messages.length && <div className="flex flex-wrap gap-2">{["Browse products", "Delivery fees", "Payment options"].map(q => <button key={q} className="rounded-full border border-line px-3 py-1" onClick={() => ask(q)}>{q}</button>)}</div>}
          {messages.map((m, i) => <div key={i} className={m.user ? "ml-8 rounded-xl bg-action p-3 text-white" : "mr-3 rounded-xl bg-subtle p-3"}>
            {!m.user && ["SI Shop helpline", "SI Shop হেল্পলাইন"].some(label =>
              m.text === label + ": " + shopPhone + "\nWhatsApp: " + shopWhatsApp
            ) ? <div className="grid gap-2">
              <p className="font-semibold">SI Shop er helpline number:</p>
              <a href={"tel:" + shopPhone} aria-label={"Call " + shopPhone} className="flex items-center gap-2 hover:underline">
                <Phone size={17} aria-hidden="true" /> {shopPhone}
              </a>
              <a href={shopWhatsApp} target="_blank" rel="noreferrer" aria-label={"WhatsApp " + shopPhone} className="flex items-center gap-2 hover:underline">
                <img src="/whatsapp-logo.png" alt="" width="17" height="17" /> {shopPhone}
              </a>
            </div> : <p className="whitespace-pre-line break-words">{m.text}</p>}
            {m.items?.map(p => <div key={p.slug}><Link to={"/product/" + p.slug} onClick={() => setOpen(false)} className="mt-2 flex items-center gap-3 border-t border-line pt-2">
              <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface">
                {p.image ? <img src={optimizeImage(p.image, 96)} alt="" loading="lazy" className="size-full object-cover" /> : <ImageIcon size={18} aria-hidden="true" />}
              </span>
              <span className="min-w-0"><strong className="block leading-snug">{p.name}</strong>
                <span className="text-xs text-secondary">{formatMoney(p.price)} · {p.available ? "In stock" : "Out of stock"}</span>
              </span></Link>
              {p.available && <Link to="/checkout" state={{ buyNow: true, product: { id: p.id, slug: p.slug, name: p.name, image: p.image, price: p.price, quantity: 1 } }}
                onClick={() => setOpen(false)} className="mt-2 inline-flex min-h-10 items-center rounded-lg bg-action px-4 font-semibold text-white">
                {language === "Bengali" ? "অর্ডার করুন" : "Order now"}
              </Link>}
            </div>)}
          </div>)}
          {busy && (
            <div role="status" className="flex w-fit items-center gap-1 rounded-xl bg-subtle px-4 py-3 text-secondary">
              <span className="sr-only">SI Shop Assistant is typing.</span>
              {[0, 150, 300].map(delay => (
                <span key={delay} aria-hidden="true" style={{ animationDelay: delay + "ms" }}
                  className="size-1.5 rounded-full bg-current motion-safe:animate-bounce" />
              ))}
            </div>
          )}
        </div>
        <form className="flex gap-2 border-t border-line p-3" onSubmit={e => { e.preventDefault(); ask(input); }}>
          <input aria-label="Your question" className="min-w-0 flex-1 rounded-lg border border-line bg-background px-3" value={input} onChange={e => setInput(e.target.value)} maxLength={500} placeholder="Ask a question…" />
          <button aria-label="Send question" disabled={busy || !input.trim()} className="rounded-lg bg-action p-3 text-white disabled:opacity-50"><Send size={18} /></button>
        </form>
      </div>
    </Dialog>}
  </>;
}
