import { shopPhone } from "../../shared/shop-contact";
import { promptFields } from "../../shared/chatbot-prompts";
import { useEffect, useState } from "react";
import { topics } from "../../shared/chatbot-topics";
import { adminRequest } from "../lib/adminApi";

const endpoint = "/api/admin/chatbot";
const field = "mt-2 w-full rounded-lg border border-line bg-background p-3 text-sm font-normal leading-relaxed text-foreground";

const panel = "min-w-0 rounded-2xl border border-line bg-surface p-5 sm:p-6";
const examples = {
  systemPrompt: "ক্রেতা যে ভাষায় কথা বলতে চান, সে ভাষায় সংক্ষেপে উত্তর দাও। বাজেট জানা না থাকলে জিজ্ঞেস করো।",
  userPrompt: "দোকানের তথ্য ব্যবহার করে উত্তর দাও। ক্রেতার প্রশ্ন: {{question}}",
  knowledge: "দোকান খোলার সময়: [দিন ও সময়]। পিকআপের ঠিকানা: [প্রযোজ্য হলে লিখুন]।",
  delivery: "ঢাকায় ডেলিভারি: ৳[চার্জ], [সময়]। ঢাকার বাইরে: ৳[চার্জ], [সময়]।",
  payment: "পেমেন্ট পদ্ধতি: [যেগুলো গ্রহণ করেন]। অগ্রিম: [কখন ও কত লাগে]। অর্ডার নিশ্চিত হয়: [ধাপ]।",
  returns: "আবেদনের সময়সীমা: [কত দিন]। শর্ত: [পণ্যের অবস্থা]। ফেরত পাঠানোর খরচ: [কে বহন করবে]। ওয়ারেন্টি: [প্রযোজ্য নিয়ম]।",
  contact: `কল / WhatsApp: ${shopPhone}। সাপোর্টের সময়: [দিন ও সময়]। অর্ডার নিয়ে যোগাযোগের সময় দিন: [প্রয়োজনীয় তথ্য]।`,
};
export default function ChatbotTraining() {
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const [aiConfigured, setAiConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    adminRequest(endpoint).then(data => { if (active) { setDraft(data.training); setAiConfigured(data.aiConfigured); } })
      .catch(error => { if (active) setNotice(error.message); });
    return () => { active = false; };
  }, []);

  function changeFaq(index, change) {
    setDraft({ ...draft, faqs: draft.faqs.map((item, i) => i === index ? { ...item, ...change } : item) });
  }
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await adminRequest(endpoint, { method: "PUT", body: JSON.stringify(draft) });
      setNotice("Saved. The chatbot will use these answers immediately.");
    } catch (error) { setNotice(error.message); }
    finally { setSaving(false); }
  }
  function renderField({ key, label, hint }, required = false) {
    return <label key={key} className="block text-sm font-semibold">{label}{required && " *"}
      {hint && <span className="mt-1 block font-normal text-secondary">{hint}</span>}
      <textarea className={field} required={required} maxLength={4000} rows={3}
        placeholder={examples[key]} value={draft[key] || ""} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
    </label>;
  }

  return <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:py-10">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl font-bold">Chatbot training</h1>
        <p className="mt-2 text-sm text-secondary">পণ্যের দাম ও স্টক ক্যাটালগ থেকে আসে। এখানে বটের ভাষা ও দোকানের নিয়ম লিখুন।</p></div>
      {draft && <button type="submit" form="chatbot-training" disabled={saving} className="rounded-lg bg-action px-5 py-2.5 font-semibold text-white">{saving ? "Saving…" : "Save answers"}</button>}
    </header>
    {notice && <p role="status" className="rounded-lg border border-line bg-surface p-3">{notice}</p>}
    {draft ? <form id="chatbot-training" onSubmit={save}><fieldset disabled={saving} className="grid min-w-0 gap-5 lg:grid-cols-2">
      <section className={panel}>
        <h2 className="text-xl font-bold">AI instructions</h2>
        <p className="mt-1 text-sm text-secondary">{aiConfigured ? "Gemini API key configured." : "Catalog mode. Set GEMINI_API_KEY on the server and restart the API for conversational replies."}</p>
        <div className="mt-5 space-y-5">{promptFields.map(item => renderField(item))}</div>
      </section>
      <section className={panel}>
        <h2 className="text-xl font-bold">Store policies</h2>
        <p className="mt-1 text-sm text-secondary">চারটি ঘরই আবশ্যিক। উদাহরণের বন্ধনীতে আপনার দোকানের সঠিক তথ্য বসান।</p>
        <div className="mt-5 space-y-4">{topics.map(item => renderField(item, true))}</div>
      </section>
      <section className={panel + " lg:col-span-2"}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="text-xl font-bold">Custom questions and answers</h2>
            <p className="mt-1 text-sm text-secondary">ক্রেতারা বারবার যে প্রশ্ন করেন, সেটি তাঁদের ভাষায় লিখুন। উত্তরে আপনার বাস্তব প্রক্রিয়াটি দিন।</p></div>
          <button type="button" className="rounded-lg border border-line px-4 py-2" disabled={draft.faqs.length >= 50} onClick={() => setDraft({ ...draft, faqs: [...draft.faqs, { question: "", answer: "" }] })}>Add question</button>
        </div>
        {draft.faqs.map((faq, i) => <div key={i} className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Question *<input required maxLength={4000} className={field} placeholder="আমার অর্ডার কীভাবে ট্র্যাক করব?" value={faq.question} onChange={e => changeFaq(i, { question: e.target.value })} /></label>
          <label className="block text-sm font-semibold">Answer *<textarea required maxLength={4000} className={field} placeholder="ট্র্যাকিং লিংক কোথায় পাবেন বা সাপোর্টে কী জানাবেন, লিখুন।" value={faq.answer} onChange={e => changeFaq(i, { answer: e.target.value })} /></label>
          <button type="button" className="justify-self-start text-sm underline" onClick={() => setDraft({ ...draft, faqs: draft.faqs.filter((_, n) => n !== i) })}>Remove question</button>
        </div>)}
      </section>
    </fieldset></form> : !notice && <p>Loading answers…</p>}
  </section>;
}