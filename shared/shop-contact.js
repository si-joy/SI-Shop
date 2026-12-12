export const shopPhone = "+8801308442726";
export const shopWhatsApp = "https://wa.me/" + shopPhone.slice(1);

export function updateShopContact(text) {
  return text.replace(/(?:https?:\/\/)?wa\.me\/\+?(?:88)?01906388629/gi, shopWhatsApp)
    .replace(/\+?(?:88)?01906388629/g, shopPhone);
}
