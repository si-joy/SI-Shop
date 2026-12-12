export const catalogImageTransform = "f_webp,q_auto:good,c_limit,w_1600";

export function compressedImageUrl(source) {
  let url;
  try { url = new URL(source); } catch { return null; }
  if (url.origin !== "https://res.cloudinary.com" || url.username || url.password || url.search || url.hash) return null;
  const match = url.pathname.match(/^\/(\w[\w-]*)\/image\/upload\/(v\d+\/.+\.(?:jpg|jpeg|png|webp|avif))$/i);
  if (!match) return null;
  return url.origin + "/" + match[1] + "/image/upload/" + catalogImageTransform + "/" + match[2];
}
