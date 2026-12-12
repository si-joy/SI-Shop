import { compressedImageUrl } from "../shared/catalog-image.js";

export function registerImageCompression(app, pool, requireAdmin) {
  app.post("/api/admin/products/compress-image", requireAdmin, async (req, res) => {
    const source = req.body?.source;
    if (typeof source !== "string" || source.length > 2048) {
      return res.status(400).json({ success: false, message: "Invalid image URL." });
    }
    const target = compressedImageUrl(source);
    const skipped = () => res.json({ success: true, status: "skipped" });
    if (!target) return skipped();
    const linked = "image_url = $1 OR $1 = ANY(gallery_urls)";
    const exists = await pool.query("SELECT id FROM public.products WHERE " + linked + " LIMIT 1", [source]);
    if (!exists.rowCount) return skipped();

    // Request the derived image before switching the catalog to its URL.
    const response = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(20000) });
    const ready = response.ok && response.headers.get("content-type")?.startsWith("image/");
    await response.body?.cancel();
    if (!ready) return res.status(502).json({ success: false, message: "Cloudinary could not prepare this image." });
    const updated = await pool.query(
      `UPDATE public.products SET
        image_url = CASE WHEN image_url = $1 THEN $2 ELSE image_url END,
        gallery_urls = array_replace(gallery_urls, $1::text, $2::text),
        updated_at = now()
       WHERE ` + linked, [source, target]);
    return res.json({ success: true, status: updated.rowCount ? "compressed" : "skipped" });
  });
}
