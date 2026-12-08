import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { resolvePreview } from "./pipeline";
import { repo } from "./db";

export async function previewCtx(token: string, countView = false) {
  const res = await resolvePreview(token);
  if (!res) notFound();
  if (countView) await repo().update("previews", { token }, { views: Number(res.preview.views) + 1 });
  return { spec: res.spec, base: `/p/${token}`, token };
}

export const previewMetadata = (title: string): Metadata => ({
  title: `${title} · Concept dimostrativo`,
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
});
