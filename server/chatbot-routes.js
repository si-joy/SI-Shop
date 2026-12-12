import { shopPhone, shopWhatsApp, updateShopContact } from "../shared/shop-contact.js";
import { requestedLanguage } from "./chatbot-language.js";
import rateLimit from "express-rate-limit";
import { geminiReply } from "./chatbot-gemini.js";
import { defaultPrompts, promptFields } from "../shared/chatbot-prompts.js";
import { topics } from "../shared/chatbot-topics.js";
import { answerQuestion } from "./chatbot-answers.js";

export function registerChatbotRoutes(app, pool, requireAdmin) {
  async function readTraining() {
    const result = await pool.query("SELECT value FROM public.si_shop_settings WHERE key = 'chatbot'");
    return { ...defaultPrompts, faqs: [], ...result.rows[0]?.value };
  }

  app.get("/api/admin/chatbot", requireAdmin, async (req, res) => {
    res.json({ success: true, training: await readTraining(), aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.put("/api/admin/chatbot", requireAdmin, async (req, res) => {
    const training = {};
    for (const { key, label } of topics) {
      const value = req.body?.[key];
      if (typeof value !== "string" || !value.trim() || value.length > 4000) {
        return res.status(400).json({ success: false, message: label + " is required (maximum 4000 characters)." });
      }
      training[key] = value.trim();
    }
    for (const { key } of promptFields) {
      const value = req.body[key] ?? defaultPrompts[key];
      if (typeof value !== "string" || value.length > 4000) {
        return res.status(400).json({ success: false, message: "Prompt fields must be text under 4001 characters." });
      }
      training[key] = value.trim() || defaultPrompts[key];
    }
    const faqs = req.body.faqs;
    if (!Array.isArray(faqs) || faqs.length > 50 || faqs.some(f => !f || ![f.question, f.answer].every(v => typeof v === "string" && v.trim() && v.length <= 4000))) {
      return res.status(400).json({ success: false, message: "Each FAQ needs a question and an answer." });
    }
    training.faqs = faqs.map(f => ({ question: f.question.trim(), answer: f.answer.trim() }));
    await pool.query("INSERT INTO public.si_shop_settings (key,value) VALUES ('chatbot',$1::jsonb) ON CONFLICT (key) DO UPDATE SET value=excluded.value,updated_at=now()", [JSON.stringify(training)]);
    res.json({ success: true, training });
  });

  app.post("/api/store/chatbot", rateLimit({ windowMs: 60000, limit: 20 }), async (req, res) => {
    const question = req.body?.question;
    if (typeof question !== "string" || !question.trim() || question.length > 500) {
      return res.status(400).json({ success: false, message: "Enter a question of up to 500 characters." });
    }
    const [training, catalog] = await Promise.all([readTraining(), pool.query("SELECT id,name,slug,price,stock,image_url,short_description,description FROM public.products WHERE is_active=true ORDER BY name")]);
    const language = requestedLanguage(question, req.body.language);
    if (/helpline|hotline|(?:support|contact|phone|whatsapp)\s*(?:number|link)|হেল্পলাইন|হটলাইন|(?:ফোন|হোয়াটসঅ্যাপ|যোগাযোগের)\s*(?:নম্বর|নাম্বার)/i.test(question)) {
      const label = language === "English" ? "SI Shop helpline" : "SI Shop হেল্পলাইন";
      return res.json({ success: true, language, reply: { text: label + ": " + shopPhone + "\nWhatsApp: " + shopWhatsApp } });
    }
    let reply;
    try {
      reply = await geminiReply({ question, language, training, products: catalog.rows, history: req.body.history, previousSlug: req.body.previousSlug });
    } catch (error) {
      console.warn("Chatbot AI unavailable", error.name, error.message?.startsWith("Gemini HTTP") ? error.message : "");
    }
    if (!reply && /order korte|order korbo|want to order|অর্ডার করতে|order this/i.test(question)) {
      const product = catalog.rows.find(p => p.slug === req.body.previousSlug && Number(p.stock) > 0);
      const options = product ? [product] : catalog.rows.filter(p => Number(p.stock) > 0);
      const items = options.map(p => ({ slug: p.slug, name: p.name, price: Number(p.price), available: true }));
      const text = language === "Bengali"
        ? (items.length ? "অর্ডার করতে পণ্যের নিচের বাটনে চাপুন।" : "এই মুহূর্তে কোনো পণ্য স্টকে নেই।")
        : (items.length ? "Choose Order now below to continue to checkout." : "There are no items in stock right now.");
      reply = { text, items, slug: product?.slug };
    }
    reply ??= answerQuestion(question, training, catalog.rows, req.body.previousSlug);
    reply.text = updateShopContact(reply.text);
    if (reply.items) {
      const bySlug = new Map(catalog.rows.map(product => [product.slug, product]));
      reply.items = reply.items.map(item => ({ ...item, id: bySlug.get(item.slug)?.id, image: bySlug.get(item.slug)?.image_url || null }));
    }
    res.json({ success: true, reply, language });
  });
}
