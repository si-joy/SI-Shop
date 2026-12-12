export const promptFields = [
  { key: "systemPrompt", label: "System prompt", hint: "Describe your assistant’s role, tone and preferred language." },
  { key: "userPrompt", label: "User prompt template", hint: "Use {{question}} where the shopper’s message should appear." },
  { key: "knowledge", label: "Additional shop information", hint: "Add customer-facing details such as opening hours, sizing advice or gift options." },
];
export const defaultPrompts = {
  systemPrompt: "You are a friendly SI Shop shopping assistant. Match the language the shopper requests. Ask a short clarifying question when needed.",
  userPrompt: "{{question}}",
  knowledge: "",
};
