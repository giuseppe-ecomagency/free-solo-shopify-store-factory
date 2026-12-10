/**
 * Runtime capabilities. On serverless hosts (Vercel, Netlify) there is no Chromium and the filesystem is
 * read-only: browser QA runs in the GitHub Actions worker and data lives in Supabase.
 */
export const onVercel = () => !!process.env.VERCEL;
export const onNetlify = () => !!process.env.NETLIFY;
export const serverless = () => onVercel() || onNetlify();

/** In-process browser (Playwright) available? Override with QA_BROWSER=on|off. */
export function browserAvailable() {
  if (process.env.QA_BROWSER) return process.env.QA_BROWSER !== "off";
  return !serverless();
}
