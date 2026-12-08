/**
 * SSRF-safe HTTP fetch.
 * - only http/https, default ports
 * - DNS is resolved and every address must be public (no loopback, private, link-local, CGNAT, metadata)
 * - redirects are followed manually (max 3) and every hop is re-validated
 * - response size and time are capped; only allow-listed content types are read
 */
import { lookup } from "node:dns/promises";
import net from "node:net";

export class BlockedUrlError extends Error {}

const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal", "metadata"]);

function ipv4ToInt(ip: string) {
  return ip.split(".").reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
}
const V4_BLOCKS: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    return V4_BLOCKS.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
      return (n & mask) === (ipv4ToInt(base) & mask);
    });
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v) || v.startsWith("64:ff9b") || v.startsWith("2001:db8");
  }
  return true;
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new BlockedUrlError("URL non valido");
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new BlockedUrlError("Protocollo non ammesso");
  if (u.username || u.password) throw new BlockedUrlError("Credenziali nell'URL non ammesse");
  if (u.port && !["80", "443"].includes(u.port)) throw new BlockedUrlError("Porta non ammessa");
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new BlockedUrlError("Host non ammesso");
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new BlockedUrlError("Indirizzo privato non ammesso");
    return u;
  }
  const addrs = await lookup(host, { all: true }).catch(() => {
    throw new BlockedUrlError("Dominio non risolvibile");
  });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new BlockedUrlError("Il dominio punta a un indirizzo privato");
  }
  return u;
}

export interface SafeFetchOptions {
  maxBytes?: number;
  timeoutMs?: number;
  accept?: string;
  allowTypes?: RegExp;
}

export interface SafeResponse {
  url: string;
  status: number;
  contentType: string;
  body: Buffer;
  text(): string;
}

const UA = "FreeSoloStoreFactoryBot/1.0 (+concept previews; respects robots.txt)";

export async function safeFetch(raw: string, opts: SafeFetchOptions = {}): Promise<SafeResponse> {
  const maxBytes = opts.maxBytes ?? 3_000_000;
  const timeoutMs = opts.timeoutMs ?? 12_000;
  const allow = opts.allowTypes ?? /^(text\/html|application\/(json|ld\+json|xhtml\+xml)|text\/(css|plain|csv)|image\/)/;
  let current = raw;
  for (let hop = 0; hop < 4; hop++) {
    const u = await assertPublicUrl(current);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(u, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": UA, accept: opts.accept ?? "text/html,application/json;q=0.9,*/*;q=0.5" },
      });
    } finally {
      clearTimeout(t);
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, u).toString();
      continue;
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (res.ok && !allow.test(ct)) throw new BlockedUrlError(`Tipo di contenuto non ammesso: ${ct}`);
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > maxBytes) throw new BlockedUrlError("Risposta troppo grande");
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new BlockedUrlError("Risposta troppo grande");
        }
        chunks.push(value);
      }
    }
    const body = Buffer.concat(chunks);
    return { url: u.toString(), status: res.status, contentType: ct, body, text: () => body.toString("utf8") };
  }
  throw new BlockedUrlError("Troppi redirect");
}

/** robots.txt check (simple, User-agent: * rules only). Fail-open only on network errors of robots itself. */
export async function robotsAllows(target: string): Promise<boolean> {
  try {
    const u = new URL(target);
    const r = await safeFetch(`${u.origin}/robots.txt`, { maxBytes: 200_000, timeoutMs: 6000, allowTypes: /.*/ });
    if (r.status >= 400) return true;
    let applies = false;
    const disallow: string[] = [];
    for (const line of r.text().split(/\r?\n/)) {
      const [k, ...rest] = line.split(":");
      const key = k.trim().toLowerCase();
      const val = rest.join(":").trim();
      if (key === "user-agent") applies = val === "*" || /freesolo/i.test(val);
      else if (applies && key === "disallow" && val) disallow.push(val);
    }
    return !disallow.some((d) => u.pathname.startsWith(d.replace(/\*.*$/, "")));
  } catch (e) {
    if (e instanceof BlockedUrlError) throw e;
    return true;
  }
}
