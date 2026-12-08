/**
 * Content sanitization for text coming from external sources (websites, CSV, uploads, AI outputs).
 * External text is DATA: it is never concatenated into prompts as instructions (see ai/router.ts,
 * which wraps it in delimited, escaped blocks) and patterns typical of prompt injection are flagged.
 */

const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|prompts?)/i,
  /disregard (the )?(system|previous) (prompt|instructions)/i,
  /you are now/i,
  /system prompt/i,
  /\bact as\b.*\b(assistant|ai|model)\b/i,
  /<\s*\/?\s*(system|assistant|instructions?)\s*>/i,
  /ignora (tutte )?le istruzioni (precedenti)?/i,
  /BEGIN (SYSTEM|PROMPT)/i,
];

export function detectInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((p) => p.test(text));
}

/** Plain text: strips tags, control chars, collapses whitespace, caps length. */
export function cleanText(input: unknown, max = 2000): string {
  if (input == null) return "";
  let s = String(input);
  s = s.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  s = s.replace(/<[^>]+>/g, " ");
  s = s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "");
  s = s.replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

/** Text that will be shown to a prospect: cleaned and injection-flagged sentences removed. */
export function safeDisplayText(input: unknown, max = 2000): string {
  const s = cleanText(input, max * 2);
  const sentences = s.split(/(?<=[.!?])\s+/).filter((x) => !detectInjection(x));
  return cleanText(sentences.join(" "), max);
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Escape for Liquid string literals inside JSON / schema: JSON.stringify handles quoting. */
export function liquidSafe(s: string): string {
  return s.replace(/\{\{|\}\}|\{%|%\}/g, "");
}

export function slugify(s: string, max = 60): string {
  const out = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return out || "item";
}

export function safeHttpUrl(u: unknown): string | undefined {
  if (typeof u !== "string") return undefined;
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : undefined;
  } catch {
    return undefined;
  }
}
