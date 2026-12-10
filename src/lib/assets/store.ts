/**
 * Asset store: images live outside the database rows.
 *
 * - Compression: every raster image is normalised with sharp (EXIF rotation, max side, WebP q80;
 *   GIF/animated kept as-is). Screenshots and uploads alike.
 * - Deduplication: content-addressed by SHA-256 of the stored bytes; the same source file
 *   (SHA-256 of the original upload) is never processed or uploaded twice for a tenant.
 * - Storage backends: Supabase Storage (private bucket, Vercel/cloud) or the `blobs` table
 *   (SQLite: local, tests, single VM).
 * - Caching: asset ids are immutable, so /api/assets/<id> is served with ETag + immutable
 *   Cache-Control, and an in-memory LRU keeps hot blobs per server instance.
 */
import { createHash } from "node:crypto";
import { TENANT, id, nowIso, repo } from "../db";
import type { Row } from "../db/schema";

export const BUCKET = "assets";
const MAX_SIDE = 2000;
const QUALITY = 80;

export interface PutAssetInput {
  bytes: Buffer;
  kind: string;
  projectId?: string | null;
  name?: string;
  license: string;
  maxSide?: number;
  /** Tall images (full-page screenshots): limit only the width, keep the page readable. */
  maxWidth?: number;
}
export interface StoredAsset {
  id: string;
  sha256: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  deduplicated: boolean;
}

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const extOf = (mime: string) => mime.split("/")[1].replace("jpeg", "jpg");

/* ------------------------------------------------------------ backends */

interface BlobBackend {
  name: "db" | "supabase";
  has(key: string): Promise<boolean>;
  put(key: string, bytes: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
}

const dbBackend: BlobBackend = {
  name: "db",
  async has(key) {
    return !!(await repo().get("blobs", { sha256: key }));
  },
  async put(key, bytes, mime) {
    if (await this.has(key)) return;
    await repo().insert("blobs", { sha256: key, mime, b64: bytes.toString("base64"), created_at: nowIso() });
  },
  async get(key) {
    const b = await repo().get("blobs", { sha256: key });
    return b ? Buffer.from(String(b.b64), "base64") : null;
  },
};

function supabaseBackend(): BlobBackend {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = (repo() as unknown as { sb: any }).sb;
  const path = (key: string) => `${TENANT()}/${key}`;
  return {
    name: "supabase",
    async has(key) {
      const dir = TENANT();
      const { data } = await sb.storage.from(BUCKET).list(dir, { search: key, limit: 1 });
      return Array.isArray(data) && data.some((o: { name: string }) => o.name === key);
    },
    async put(key, bytes, mime) {
      const { error } = await sb.storage.from(BUCKET).upload(path(key), bytes, { contentType: mime, upsert: false, cacheControl: "31536000" });
      if (error && !/exists|duplicate/i.test(String(error.message))) throw new Error(`Storage: ${error.message}`);
    },
    async get(key) {
      const { data, error } = await sb.storage.from(BUCKET).download(path(key));
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
  };
}

export function blobBackend(): BlobBackend {
  return repo().driver === "supabase" ? supabaseBackend() : dbBackend;
}

/* ------------------------------------------------------------ LRU cache (per instance) */

const LRU_MAX_BYTES = 48 * 1024 * 1024;
const lru = new Map<string, Buffer>();
let lruBytes = 0;
function lruGet(k: string) {
  const v = lru.get(k);
  if (v) {
    lru.delete(k);
    lru.set(k, v);
  }
  return v;
}
function lruSet(k: string, v: Buffer) {
  if (v.length > LRU_MAX_BYTES / 4 || lru.has(k)) return;
  lru.set(k, v);
  lruBytes += v.length;
  for (const [ok, ov] of lru) {
    if (lruBytes <= LRU_MAX_BYTES) break;
    lru.delete(ok);
    lruBytes -= ov.length;
  }
}
export const cacheStats = () => ({ entries: lru.size, bytes: lruBytes });

/* ------------------------------------------------------------ compression */

const WEBP_MAX = 16000; // WebP hard limit is 16383 px per side

export async function compressImage(src: Buffer, maxSide = MAX_SIDE, maxWidth?: number) {
  const sharp = (await import("sharp")).default;
  let meta;
  try {
    meta = await sharp(src, { animated: true }).metadata();
  } catch {
    throw new Error("Immagine non leggibile");
  }
  if (!meta.format || !["jpeg", "png", "webp", "gif", "avif", "tiff", "heif"].includes(meta.format)) throw new Error(`Formato non supportato: ${meta.format}`);
  if ((meta.pages ?? 1) > 1) return { bytes: src, mime: `image/${meta.format}`, width: meta.width, height: meta.pageHeight ?? meta.height };
  let pipeline = sharp(src).rotate();
  if (maxWidth) {
    const w = Math.min(meta.width ?? maxWidth, maxWidth);
    const h = Math.round(((meta.height ?? 1) * w) / (meta.width ?? w));
    pipeline = sharp(await pipeline.resize({ width: w, withoutEnlargement: true }).toBuffer());
    if (h > WEBP_MAX) pipeline = pipeline.extract({ left: 0, top: 0, width: w, height: WEBP_MAX });
  } else pipeline = pipeline.resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true });
  const out = await pipeline.webp({ quality: QUALITY, effort: 4 }).toBuffer({ resolveWithObject: true });
  // keep the original when re-encoding would not save space (already optimised small files)
  const fits = maxWidth ? (meta.width ?? 0) <= maxWidth && (meta.height ?? 0) <= WEBP_MAX : Math.max(meta.width ?? 0, meta.height ?? 0) <= maxSide;
  if (out.data.length >= src.length && fits && ["webp", "jpeg", "png"].includes(meta.format)) {
    return { bytes: src, mime: `image/${meta.format}`, width: meta.width, height: meta.height };
  }
  return { bytes: out.data, mime: "image/webp", width: out.info.width, height: out.info.height };
}

/* ------------------------------------------------------------ public API */

export async function putAsset(input: PutAssetInput): Promise<StoredAsset> {
  const r = repo();
  const srcSha = sha(input.bytes);
  const prior = await r.get("assets", { tenant_id: TENANT(), src_sha256: srcSha });
  let sha256: string, mime: string, size: number, width: number | undefined, height: number | undefined;
  let deduplicated = false;
  if (prior?.sha256) {
    ({ sha256, mime } = prior as { sha256: string; mime: string });
    size = Number(prior.size);
    width = prior.width == null ? undefined : Number(prior.width);
    height = prior.height == null ? undefined : Number(prior.height);
    deduplicated = true;
  } else {
    const c = await compressImage(input.bytes, input.maxSide, input.maxWidth);
    sha256 = sha(c.bytes);
    mime = c.mime;
    size = c.bytes.length;
    width = c.width;
    height = c.height;
    const be = blobBackend();
    if (await be.has(`${sha256}.${extOf(mime)}`)) deduplicated = true;
    else await be.put(`${sha256}.${extOf(mime)}`, c.bytes, mime);
    lruSet(sha256, c.bytes);
  }
  const aid = id();
  await r.insert("assets", {
    id: aid, tenant_id: TENANT(), project_id: input.projectId ?? null, kind: input.kind, mime, b64: "", license: input.license,
    name: input.name ?? null, created_at: nowIso(), sha256, src_sha256: srcSha, size, width: width ?? null, height: height ?? null,
  });
  return { id: aid, sha256, mime, size, width, height, deduplicated };
}

export async function assetRow(assetId: string, tenant?: string): Promise<Row | undefined> {
  return repo().get("assets", tenant ? { id: assetId, tenant_id: tenant } : { id: assetId });
}

/** Bytes of an asset (new content-addressed storage, or legacy base64 rows). */
export async function readAsset(assetId: string, tenant?: string): Promise<{ bytes: Buffer; mime: string; etag: string } | null> {
  const a = await assetRow(assetId, tenant);
  if (!a) return null;
  const mime = String(a.mime);
  if (a.sha256) {
    const key = String(a.sha256);
    const hit = lruGet(key);
    if (hit) return { bytes: hit, mime, etag: key };
    const bytes = await blobBackend().get(`${key}.${extOf(mime)}`);
    if (!bytes) return null;
    lruSet(key, bytes);
    return { bytes, mime, etag: key };
  }
  if (!a.b64) return null;
  const bytes = Buffer.from(String(a.b64), "base64");
  return { bytes, mime, etag: sha(bytes) };
}

/** Move legacy base64 rows to the blob store (compressing + deduplicating). Idempotent. */
export async function migrateLegacyAssets(limit = 50) {
  const r = repo();
  const rows = (await r.list("assets", { where: { tenant_id: TENANT() }, limit: 5000 })).filter((a) => !a.sha256 && a.b64).slice(0, limit);
  let moved = 0, savedBytes = 0;
  for (const a of rows) {
    const src = Buffer.from(String(a.b64), "base64");
    const c = await compressImage(src);
    const key = sha(c.bytes);
    const be = blobBackend();
    if (!(await be.has(`${key}.${extOf(c.mime)}`))) await be.put(`${key}.${extOf(c.mime)}`, c.bytes, c.mime);
    await r.update("assets", { id: a.id }, { b64: "", mime: c.mime, sha256: key, src_sha256: sha(src), size: c.bytes.length, width: c.width ?? null, height: c.height ?? null });
    moved++;
    savedBytes += String(a.b64).length - c.bytes.length;
  }
  return { moved, remaining: Math.max(0, rows.length === limit ? -1 : 0), savedBytes };
}

export async function storageStats() {
  const rows = await repo().list("assets", { where: { tenant_id: TENANT() }, limit: 20000 });
  const unique = new Map<string, number>();
  let legacy = 0;
  for (const a of rows) {
    if (a.sha256) unique.set(String(a.sha256), Number(a.size ?? 0));
    else if (a.b64) legacy++;
  }
  const bytes = [...unique.values()].reduce((x, y) => x + y, 0);
  return { assets: rows.length, uniqueBlobs: unique.size, bytes, legacy, backend: blobBackend().name };
}
