// Password unica Free Solo: il titolare entra in ogni app con l'utente di Auto Broker (Supabase Auth, registrazioni chiuse).
// La password si cambia e si recupera in un posto solo (RESET_URL). Qui non si salva né si registra nulla.
// La chiave è quella pubblicabile di Supabase, non un segreto. L'email del titolare è presente solo come impronta.
const SSO_URL = "https://nlijzogdwibgwosnkwxe.supabase.co";
const SSO_KEY = "sb_publishable_MukXa45xDoyST5zcg8IR9Q_RrnRR_By";
const OWNER_SHA256 = "cdb762b1e6571cc4c7479aa3142366a2ecd5f0784a49db564ff9483423d4efc8";
export const RESET_URL = "https://radar-auto-360.netlify.app/password-dimenticata";

export async function isOwnerEmail(email: string): Promise<boolean> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") === OWNER_SHA256;
}

/** "ok" solo se l'email è quella del titolare e la password è giusta; ogni altro caso resta chiuso. */
export async function verifyOwnerPassword(
  email: string,
  password: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
): Promise<"ok" | "wrong" | "limited" | "down"> {
  const address = email.trim().toLowerCase();
  if (!password || password.length > 500 || !(await isOwnerEmail(address))) return "wrong";
  try {
    const res = await fetchImpl(`${SSO_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: SSO_KEY, "content-type": "application/json" },
      body: JSON.stringify({ email: address, password }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 429) return "limited";
    if (res.status >= 500) return "down";
    if (!res.ok) return "wrong";
    const data = (await res.json()) as { access_token?: string; user?: { email?: string } };
    if (!data.access_token || data.user?.email?.toLowerCase() !== address) return "wrong";
    // Serviva solo la verifica: la sessione di Auto Broker appena aperta si chiude subito.
    await fetchImpl(`${SSO_URL}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { apikey: SSO_KEY, authorization: `Bearer ${data.access_token}` },
      signal: AbortSignal.timeout(5_000),
    }).catch(() => undefined);
    return "ok";
  } catch {
    return "down";
  }
}
