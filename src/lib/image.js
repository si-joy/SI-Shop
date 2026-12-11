// SMALLER, FASTER IMAGES
// Cloudinary can resize and compress an image on the fly: we add
// "f_auto,q_auto,w_<width>" to the address. f_auto sends WebP/AVIF to browsers
// that support it, q_auto picks the smallest file that still looks sharp.
// Images that are not on Cloudinary are returned unchanged.
export function optimizeImage(url, width = 600) {
  const value = String(url || "");
  if (!value.includes("res.cloudinary.com") || !value.includes("/image/upload/")) {
    return value;
  }
  // already transformed
  if (/\/image\/upload\/[^/]*(f_auto|q_auto|w_\d)/.test(value)) return value;

  return value.replace(
    "/image/upload/",
    `/image/upload/f_auto,q_auto,c_limit,w_${Math.round(width)}/`
  );
}

// srcSet for sharp images on high-density phone screens
export function imageSrcSet(url, width) {
  if (!String(url || "").includes("res.cloudinary.com")) return undefined;
  return `${optimizeImage(url, width)} 1x, ${optimizeImage(url, width * 2)} 2x`;
}
