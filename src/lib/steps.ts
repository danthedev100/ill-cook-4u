export function splitStepContent(content: string) {
  const cleaned = content.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const parts = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/g)
    .map((part) => part.trim())
    .filter(Boolean);

  return parts.length > 0 ? parts : [cleaned];
}
