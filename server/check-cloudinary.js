// CHECK CLOUDINARY KEYS
// Run: node server/check-cloudinary.js
// Tells you whether the Cloudinary keys in .env.server work. Prints no secrets.
import dotenv from "dotenv";
import cloudinary from "cloudinary";

dotenv.config({ path: ".env.server", quiet: true });

const name = process.env.CLOUDINARY_CLOUD_NAME || "";
const key = process.env.CLOUDINARY_API_KEY || "";
const secret = process.env.CLOUDINARY_API_SECRET || "";

console.log(`Cloud name: ${name || "(missing)"}`);
console.log(`API key:    ${key ? `…${key.slice(-4)} (${key.length} chars)` : "(missing)"}`);
console.log(`API secret: ${secret ? `${secret.length} chars` : "(missing)"}`);

if (/\s|"|'/.test(name + key + secret)) {
  console.log("! A value has a space or quote mark in it — remove it in .env.server");
}

cloudinary.v2.config({ cloud_name: name, api_key: key, api_secret: secret, secure: true });

const show = (error) =>
  `${error.error?.http_code || error.http_code || ""} ${error.error?.message || error.message || JSON.stringify(error)}`;

try {
  await cloudinary.v2.api.ping();
  console.log("\nCLOUDINARY OK — keys work.");
} catch (error) {
  console.log(`\nCLOUDINARY FAILED ${show(error)}`);
}

// 1) tiny test picture made on this computer
const tinyPng =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

try {
  const r = await cloudinary.v2.uploader.upload(tinyPng, { folder: "si-shop/test", public_id: "check" });
  console.log(`TEST 1 upload OK (${r.format})`);
  await cloudinary.v2.uploader.destroy("lumiso/test/check").catch(() => {});
} catch (error) {
  console.log(`TEST 1 upload FAILED ${show(error)}`);
}

// 2) one product picture downloaded by this computer
const imageUrl =
  "https://cdn.prod.website-files.com/6a68cfeb9d339a1fe6b21a51/6aa64e968e385df7131a4d0b_f7d9adcff08e16414d27c734f0ad7938.jpg_960x960q80.jpg_.avif";

try {
  const response = await fetch(imageUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36" },
  });
  const type = (response.headers.get("content-type") || "").split(";")[0];
  const buffer = Buffer.from(await response.arrayBuffer());
  console.log(`TEST 2 download ${response.status}, ${type}, ${buffer.length} bytes`);

  if (response.ok) {
    try {
      const r = await cloudinary.v2.uploader.upload(`data:${type};base64,${buffer.toString("base64")}`, {
        folder: "si-shop/test",
        public_id: "check2",
      });
      console.log(`TEST 2 upload OK (${r.format})`);
      await cloudinary.v2.uploader.destroy("lumiso/test/check2").catch(() => {});
    } catch (error) {
      console.log(`TEST 2 upload FAILED ${show(error)}`);
    }

    try {
      const r = await cloudinary.v2.uploader.upload(`data:${type};base64,${buffer.toString("base64")}`, {
        folder: "si-shop/test",
        public_id: "check3",
        format: "webp",
      });
      console.log(`TEST 3 upload as webp OK (${r.format})`);
      await cloudinary.v2.uploader.destroy("lumiso/test/check3").catch(() => {});
    } catch (error) {
      console.log(`TEST 3 upload as webp FAILED ${show(error)}`);
    }
  }
} catch (error) {
  console.log(`TEST 2 download FAILED ${error.message}`);
}

// 4) raw upload request, to read Cloudinary's own error text
try {
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: "si-shop/test", public_id: "check4", timestamp };
  const signature = cloudinary.v2.utils.api_sign_request(params, secret);
  const form = new FormData();
  form.append("file", tinyPng);
  form.append("api_key", key);
  form.append("timestamp", String(timestamp));
  form.append("folder", "si-shop/test");
  form.append("public_id", "check4");
  form.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${name}/image/upload`, {
    method: "POST",
    body: form,
  });
  const text = await response.text();
  console.log(`TEST 4 raw upload ${response.status}: ${text.slice(0, 300).replace(/\s+/g, " ")}`);
  if (response.ok) await cloudinary.v2.uploader.destroy("lumiso/test/check4").catch(() => {});
} catch (error) {
  console.log(`TEST 4 raw upload FAILED ${error.message}`);
}
