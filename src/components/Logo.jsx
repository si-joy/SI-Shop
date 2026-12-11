// SI SHOP LOGO
// The LS monogram with the SI SHOP name (files in /public).
// tone="dark" for light backgrounds, tone="light" for dark backgrounds.
const HEIGHTS = {
  sm: "h-7",
  md: "h-8 sm:h-9",
  lg: "h-12",
};

export default function Logo({ tone = "dark", size = "md", className = "" }) {
  return (
    <img
      src={tone === "light" ? "/logo-white.svg" : "/logo.svg"}
      alt="SI Shop"
      width="260"
      height="80"
      className={`si-logo-${tone} block w-auto select-none ${HEIGHTS[size] || HEIGHTS.md} ${className}`}
      draggable="false"
    />
  );
}

// SQUARE ICON (the LS monogram on navy)
export function LogoMark({ className = "h-10 w-10" }) {
  return <img src="/favicon.svg" alt="" aria-hidden="true" className={`rounded-xl ${className}`} />;
}
