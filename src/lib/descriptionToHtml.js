const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Support older plain-text descriptions
export const descriptionToHtml = (value = "") => {
  const content = String(value || "");

  if (
    /^\s*<(p|h[1-6]|ul|ol|div|blockquote|img|pre)\b/i.test(
      content
    )
  ) {
    return content;
  }

  return content
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? `<p>${escapeHtml(line)}</p>`
        : "<p><br></p>"
    )
    .join("");
};
