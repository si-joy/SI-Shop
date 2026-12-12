import { topics } from "../shared/chatbot-topics.js";
const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const stop = new Set("what is are the a an of for in how much do you have any ki koto er ta ache amar কি কী কত এর আছে দাম price stock details".split(" "));
function words(value) {
  return [...new Set(normalize(value).split(" ").filter(word => word && !stop.has(word)))];
}
function score(query, text) {
  const tokens = new Set(words(text));
  return query.reduce((n, word) => n + Number(tokens.has(word)), 0);
}

export function answerQuestion(question, training, products, previousSlug) {
  const query = words(question);
  const q = normalize(question);
  if (/^(hi|hello|hey)$/.test(q)) return { text: "Hi! Are you looking for a particular product?" };
  const faq = (training.faqs || []).map(item => ({ ...item, hits: score(query, item.question) }))
    .sort((a, b) => b.hits - a.hits)
    .find(item => normalize(item.question) === q || item.hits >= Math.max(2, Math.ceil(words(item.question).length * 0.6)));
  if (faq) return { text: faq.answer };
  const topic = topics.find(t => score(query, t.words));
  if (topic) return { text: training[topic.key] || "The shop has not added that information yet." };

  const matches = products.map(p => ({ p, hits: score(query, p.name) }))
    .filter(row => row.hits).sort((a, b) => b.hits - a.hits);
  const best = matches.filter(row => row.hits === matches[0]?.hits).map(row => row.p);
  const followup = /দাম|স্টক|বিস্তারিত|price|stock|details|available|dam|koto/.test(q);
  if (!best.length && followup && previousSlug) {
    const previous = products.find(p => p.slug === previousSlug);
    if (previous) best.push(previous);
  }
  const list = /products?|catalog|collection|পণ্য|প্রোডাক্ট|সবগুলো/.test(q);
  if (!best.length && !list) return { text: "Tell me a product name, or ask about delivery, payments or returns." };
  const rows = best.length ? best : products;
  const items = rows.map(p => ({ name: p.name, slug: p.slug, price: Number(p.price), available: Number(p.stock) > 0 }));
  if (best.length === 1) {
    const product = best[0];
    const detail = (product.short_description || product.description || "").replace(/<[^>]+>/g, " ").trim();
    return { text: detail || product.name, items, slug: product.slug };
  }
  return { text: rows.length ? "Select a product below to see its details." : "There are no products available right now.", items };
}
