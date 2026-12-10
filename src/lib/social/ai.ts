/**
 * Optional AI vision pass of the Social DNA Engine, through the provider router (task "vision",
 * budget/free-tier policy, fallback, injection-safe). The output is zod-validated structured JSON and is
 * only ever merged as `inferred`, never overriding deterministic evidence. With no provider configured
 * (default) it returns ok:false and the engine stays deterministic.
 */
import { z } from "zod";
import { dataBlock, runWithFallback, type RunResult } from "../ai/router";
import { detectInjection } from "../security/sanitize";

export const SocialVisionOut = z.object({
  heroStyle: z.enum(["cinematic", "split", "editorial", "type-led", "mosaic"]).optional(),
  gridStyle: z.enum(["uniform", "asymmetric", "editorial", "immersive"]).optional(),
  density: z.enum(["airy", "balanced", "dense"]).optional(),
  motion: z.enum(["still", "subtle", "expressive"]).optional(),
  storytelling: z.enum(["product-first", "story-first", "lookbook-first", "craft-first"]).optional(),
  subject: z.enum(["product", "person", "scene", "detail", "mixed"]).optional(),
  mood: z.array(z.string().min(2).max(40)).max(6).default([]),
  observations: z.array(z.string().min(2).max(160)).max(6).default([]),
});
export type SocialVisionOut = z.infer<typeof SocialVisionOut>;

export async function aiSocialReading(input: { brand: string; locale: string; images: { mime: string; bytes: Buffer }[]; captions: string[]; projectId?: string }): Promise<
  { ok: true; value: SocialVisionOut; provider: string; model: string; attempts: RunResult<SocialVisionOut>["attempts"] } | { ok: false; attempts: RunResult<SocialVisionOut>["attempts"] }
> {
  if (!input.images.length) return { ok: false, attempts: [] };
  const prompt = [
    `You are reviewing ${input.images.length} images from the brand "${input.brand.replace(/"/g, "")}" (social posts / product photos authorised by the brand).`,
    `Classify the visual identity. Return JSON with optional enums: heroStyle (cinematic|split|editorial|type-led|mosaic), gridStyle (uniform|asymmetric|editorial|immersive), density (airy|balanced|dense), motion (still|subtle|expressive), storytelling (product-first|story-first|lookbook-first|craft-first), subject (product|person|scene|detail|mixed), plus "mood" (≤6 keywords) and "observations" (≤6 short visible facts about light, framing, background, colour).`,
    `Write mood/observations in locale "${input.locale}". Describe only what is visible. Do not identify people. Do not guess prices, quality or certifications.`,
    input.captions.length ? dataBlock("captions", input.captions.slice(0, 12).join("\n---\n")) : "",
  ].filter(Boolean).join("\n\n");
  const res = await runWithFallback("vision", SocialVisionOut, () => ({ prompt, images: input.images.slice(0, 6), maxOut: 600 }), {
    validate: (v) => (detectInjection(JSON.stringify(v)) ? ["output contiene istruzioni"] : []),
    projectId: input.projectId,
    estIn: 1800 * Math.min(6, input.images.length),
    estOut: 350,
  });
  return res.ok && res.value ? { ok: true, value: res.value, provider: res.provider, model: res.model, attempts: res.attempts } : { ok: false, attempts: res.attempts };
}
