/**
 * Runtime capabilities. On Vercel there is no Chromium and the filesystem is read-only:
 * browser QA runs in the GitHub Actions worker and data lives in Supabase.
 */
export const onVercel = () => !!process.env.VERCEL;

/** In-process browser (Playwright) available? Override with QA_BROWSER=on|off. */
export function browserAvailable() {
  if (process.env.QA_BROWSER) return process.env.QA_BROWSER !== "off";
  return !onVercel();
}
