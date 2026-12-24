/**
 * Temporary install link for a Shopify theme.
 * Shopify's Admin API (themeCreate with `source`) and the "Add theme from URL" flow download the theme
 * ZIP from a public URL. The link is random, expires (default 30 min), points at one exact version and
 * is created only after the human production approval for that version.
 */
import crypto from "node:crypto";
import { getSetting, setSetting } from "@/lib/queue/engine";

export type InstallLink = { token: string; projectId: string; version: number; store: string; exp: string };
export const INSTALL_LINK_TTL_MIN = 30;
const KEY = (t: string) => `theme_link:${t}`;
export const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

export async function createInstallLink(projectId: string, version: number, store: string, ttlMin = INSTALL_LINK_TTL_MIN): Promise<InstallLink> {
  const token = crypto.randomBytes(24).toString("base64url");
  const link: InstallLink = { token, projectId, version, store, exp: new Date(Date.now() + ttlMin * 60_000).toISOString() };
  await setSetting(KEY(token), link);
  await setSetting(`theme_link_last:${projectId}`, link);
  return link;
}

export async function resolveInstallLink(token: string): Promise<InstallLink | null> {
  if (!TOKEN_RE.test(token)) return null;
  const link = await getSetting<InstallLink | null>(KEY(token), null);
  if (!link || Date.parse(link.exp) < Date.now()) return null;
  return link;
}

export async function lastInstallLink(projectId: string): Promise<InstallLink | null> {
  const link = await getSetting<InstallLink | null>(`theme_link_last:${projectId}`, null);
  return link && Date.parse(link.exp) > Date.now() ? link : null;
}
