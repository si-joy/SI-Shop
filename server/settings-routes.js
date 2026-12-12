// LUMISO SETTINGS API (thank you card text)

export const DEFAULT_CARD = {
  title: "ধন্যবাদ!",
  message:
    "SI Shop-এর সাথে থাকার জন্য আন্তরিক ধন্যবাদ। আপনার ঘর আলোয় ভরে উঠুক। কোনো সমস্যা হলে আমাদের সাথে যোগাযোগ করুন।",
  offer: "",
  footer: "SI Shop",
};

const LIMITS = { title: 60, message: 400, offer: 150, footer: 120 };

export function registerSettingsRoutes(app, pool, requireAdmin) {
  app.get("/api/admin/settings/thank-you-card", requireAdmin, async (req, res) => {
    try {
      const result = await pool.query(
        "SELECT value FROM public.si_shop_settings WHERE key = 'thank_you_card'"
      );
      return res.json({ success: true, card: { ...DEFAULT_CARD, ...(result.rows[0]?.value || {}) } });
    } catch (error) {
      if (error.code === "42P01") {
        return res.json({ success: true, card: DEFAULT_CARD });
      }
      console.error("Card settings error:", error);
      return res.status(500).json({ success: false, message: "Unable to load card settings." });
    }
  });

  app.put("/api/admin/settings/thank-you-card", requireAdmin, async (req, res) => {
    const card = {};

    for (const [key, max] of Object.entries(LIMITS)) {
      card[key] = String(req.body?.[key] ?? "").trim().slice(0, max);
    }

    if (!card.title || !card.message) {
      return res.status(400).json({ success: false, message: "Title and message are required." });
    }

    try {
      await pool.query(
        `
        INSERT INTO public.si_shop_settings (key, value, updated_at)
        VALUES ('thank_you_card', $1::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `,
        [JSON.stringify(card)]
      );
      return res.json({ success: true, card, message: "Thank you card saved." });
    } catch (error) {
      console.error("Card settings error:", error);
      return res.status(500).json({ success: false, message: "Unable to save card settings." });
    }
  });
}
