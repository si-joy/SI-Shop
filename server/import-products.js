// IMPORT LUMISO PRODUCTS (from lumisobd.com) INTO THE DATABASE
// Run: npm run import-products
//
// Reads server/seed/lumiso-products.json, copies every image to your
// Cloudinary account (so they keep working even if the old site closes),
// then adds the product. Running it again updates products with the same slug.
// Stock starts at 0 — add stock with Purchases in the admin panel.
//
// Images only (e.g. after deleting them in Cloudinary):
//   npm run import-products -- --images-only
// re-uploads the pictures and updates ONLY image_url and gallery_urls,
// so prices, stock, descriptions and other edits stay as they are.
import dotenv from "dotenv";
import pg from "pg";
import cloudinary from "cloudinary";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: ".env.server", quiet: true });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing in .env.server");
  process.exit(1);
}

const imagesOnly = process.argv.includes("--images-only");
const cloud = cloudinary.v2;
const canUpload = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (canUpload) {
  cloud.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Some image hosts (e.g. Webflow's CDN) refuse Cloudinary's own download,
// so this computer downloads the picture first and sends the file itself.
async function downloadAsDataUri(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
      Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
    },
  });

  if (!response.ok) {
    throw new Error(`download failed (${response.status})`);
  }

  const type = (response.headers.get("content-type") || "image/jpeg").split(";")[0];
  const buffer = Buffer.from(await response.arrayBuffer());
  return `data:${type};base64,${buffer.toString("base64")}`;
}

async function copyImage(url, slug, index) {
  if (!canUpload) return url;

  const options = {
    folder: "si-shop/products",
    public_id: `${slug}-${index + 1}`,
    overwrite: true,
    invalidate: true,
    format: "webp",
    transformation: [{ width: 1200, height: 1200, crop: "limit", quality: "auto" }],
  };

  try {
    const result = await cloud.uploader.upload(await downloadAsDataUri(url), options);
    return result.secure_url;
  } catch (firstError) {
    try {
      const result = await cloud.uploader.upload(url, options);
      return result.secure_url;
    } catch (error) {
      const reason = firstError.message || firstError.error?.message;
      console.log(`   ! image ${index + 1} kept on old link (${reason})`);
      return url;
    }
  }
}

async function main() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "seed", "lumiso-products.json");
  const products = JSON.parse(await readFile(file, "utf8"));
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

  console.log(canUpload ? "Images will be copied to Cloudinary.\n" : "Cloudinary not configured: using original image links.\n");
  if (imagesOnly) console.log("Images only: prices, stock and descriptions are not touched.\n");

  let added = 0;
  let updated = 0;

  try {
    for (const product of products) {
      console.log(`→ ${product.name}`);

      const images = [];
      for (const [index, url] of product.images.entries()) {
        images.push(await copyImage(url, product.slug, index));
      }

      const [imageUrl, ...gallery] = images;
      const client = await pool.connect();

      try {
        await client.query("BEGIN");

        const existing = await client.query(
          "SELECT id FROM public.products WHERE slug = $1 FOR UPDATE",
          [product.slug]
        );

        if (imagesOnly) {
          if (existing.rows[0]) {
            await client.query(
              `UPDATE public.products
               SET image_url = $1, gallery_urls = $2, updated_at = NOW()
               WHERE id = $3`,
              [imageUrl, gallery, existing.rows[0].id]
            );
            updated += 1;
          } else {
            console.log("   ! not in the store, skipped");
          }
        } else if (existing.rows[0]) {
          await client.query(
            `
            UPDATE public.products
            SET name = $1, price = $2, regular_price = $3,
                short_description = $4, description = $5,
                image_url = $6, gallery_urls = $7,
                is_featured = $8, is_best_seller = $9,
                is_active = true, updated_at = NOW()
            WHERE id = $10
            `,
            [
              product.name,
              product.price,
              product.regular_price,
              product.short_description,
              product.description,
              imageUrl,
              gallery,
              product.is_featured,
              product.is_best_seller,
              existing.rows[0].id,
            ]
          );
          updated += 1;
        } else {
          const inserted = await client.query(
            `
            INSERT INTO public.products (
              name, slug, price, regular_price, stock, cost_price,
              low_stock_threshold, short_description, description,
              image_url, gallery_urls, is_active, is_featured, is_best_seller
            )
            VALUES ($1, $2, $3, $4, $5, $6, 5, $7, $8, $9, $10, true, $11, $12)
            RETURNING id, stock
            `,
            [
              product.name,
              product.slug,
              product.price,
              product.regular_price,
              product.stock || 0,
              product.cost_price || 0,
              product.short_description,
              product.description,
              imageUrl,
              gallery,
              product.is_featured,
              product.is_best_seller,
            ]
          );

          await client.query(
            `
            INSERT INTO public.stock_movements
              (product_id, change, stock_after, movement_type, note, created_by)
            VALUES ($1, $2, $2, 'opening', 'Imported from lumisobd.com', 'import')
            `,
            [inserted.rows[0].id, inserted.rows[0].stock]
          );
          added += 1;
        }

        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    }

    console.log(`\nIMPORT DONE: ${added} added, ${updated} updated.`);
    if (!imagesOnly) console.log("Stock is 0. Add stock: Admin → Purchases → New Purchase.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Import failed:", error.message);
  process.exit(1);
});
