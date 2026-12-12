export function requestedLanguage(question, previous) {
  if (/\bbanglish\b|বাংলিশ/i.test(question)) return "Banglish";
  if (/\b(bangla(?:y|te)?|bengali)\b|বাংলা/i.test(question)) return "Bengali";
  if (/\benglish\b|ইংরেজি/i.test(question)) return "English";
  if (["English", "Bengali", "Banglish"].includes(previous)) return previous;
  if (/[\u0980-\u09ff]/.test(question)) return "Bengali";
  if (/\b(ami|amake|korte|chai|cai|koto|ache|bolen|den)\b/i.test(question)) return "Banglish";
}
