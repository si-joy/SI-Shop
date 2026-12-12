(() => {
  let saved;
  try {
    saved = localStorage.getItem("si-shop-theme");
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }

  document.documentElement.dataset.theme =
    saved === "dark" || saved === "light"
      ? saved
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
})();
