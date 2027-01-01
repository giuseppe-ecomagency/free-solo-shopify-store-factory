/**
 * End-to-end: autenticazione, generazione dei 5 settori dalla dashboard, navigazione dell'anteprima
 * su desktop e mobile, editor, QA con screenshot, export, batch, materiali di vendita, revoca link.
 * Tutti i brand sono INVENTATI (dati di prova).
 */
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import JSZip from "jszip";

const PW = "e2e-password-di-prova";
const SHOTS = "artifacts/screenshots";
fs.mkdirSync(SHOTS, { recursive: true });

const SECTORS = [
  { key: "fashion", name: "Atelier Nebbia (prova)", industry: "fashion", description: "Abbigliamento donna sartoriale, capispalla in lana e cashmere, collezioni stagionali in edizione limitata.", colors: "#6b2737, #f4efe8",
    products: "Cappotto vestaglia in lana | 420 | Capispalla | XS,S,M,L | Cammello,Nero\nMaglione girocollo cashmere | 260 | Maglieria | S,M,L | Grigio\nAbito midi in seta | | Abiti | S,M" },
  { key: "beauty", name: "Lumea Skin Lab (prova)", industry: "skincare", description: "Skincare essenziale: sieri, creme viso e detergenti delicati per pelli sensibili.", colors: "#e8c5b5, #2f4f4f",
    products: "Siero idratante | 32 | Sieri\nCrema viso barriera | 38 | Creme\nDetergente gel delicato | 19 | Detergenti" },
  { key: "jewelry", name: "Oro di Mare Gioielli (prova)", industry: "jewelry", description: "Gioielleria artigianale: anelli, collane e orecchini in argento 925 e oro 18kt.", colors: "",
    products: "Anello Onda argento 925 | 89 | Anelli | 12,14,16\nCollana Conchiglia oro 18kt | 340 | Collane\nOrecchini Perla | | Orecchini" },
  { key: "food", name: "Bottega Ulivo Antico (prova)", industry: "food", description: "Olio extravergine di oliva, conserve e pasta artigianale dalla Calabria. Box regalo.", colors: "#556b2f",
    products: "Olio extravergine 750 ml | 16.5 | Dispensa\nBox regalo Sapori di Calabria | 49 | Box regalo" },
  { key: "furniture", name: "Legnoforma Design (prova)", industry: "furniture", description: "Arredamento su misura e complementi in legno massello: tavoli, sedie, illuminazione.", colors: "",
    products: "Tavolo Rovere 200 | | Soggiorno\nLampada Arco | 290 | Illuminazione" },
];

async function scrollAll(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
    window.scrollTo(0, 0);
  });
}

async function login(page: Page) {
  await page.goto("/login");
  await page.locator("input[name=email]").fill("operatore@example.com");
  await page.locator("input[name=password]").fill(PW);
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const created: Record<string, { projectUrl: string; previewPath: string }> = {};

test.describe.configure({ mode: "serial" });

test("auth: dashboard and APIs are protected", async ({ page, request }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  expect((await request.get("/api/worker")).status()).toBe(401);
  expect((await request.get("/api/handoff")).status()).toBe(401);
  await page.locator("input[name=email]").fill("operatore@example.com");
  await page.locator("input[name=password]").fill("sbagliata");
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page.getByText("Email o password non corretti")).toBeVisible();
  await login(page);
  const w = await request.get("/api/worker", { headers: { authorization: "Bearer e2e-cron-secret" } });
  expect(w.status()).toBe(200);
});

for (const s of SECTORS) {
  test(`generate ${s.key} from the dashboard`, async ({ page }) => {
    await login(page);
    await page.goto("/dashboard/new");
    await page.getByLabel("Nome del brand").fill(s.name);
    await page.getByLabel("Settore (facoltativo, altrimenti rilevato)").selectOption(s.industry);
    await page.getByLabel("Descrizione (testo del brand, bio)").fill(s.description);
    if (s.colors) await page.getByLabel("Colori del brand (hex, separati da virgola)").fill(s.colors);
    await page.locator('textarea[name="products"]').fill(s.products);
    if (s.key === "food") await page.locator('input[name="extraLocales"][value="en"]').check();
    const t0 = Date.now();
    await page.getByRole("button", { name: "Genera anteprima" }).click();
    await expect(page).toHaveURL(/\/dashboard\/projects\/[0-9a-f-]{36}/);
    const ms = Date.now() - t0;
    await expect(page.getByRole("heading", { level: 1 })).toContainText(s.name.split(" (")[0]);
    const previewPath = (await page.locator("section code").first().textContent())!.trim();
    created[s.key] = { projectUrl: page.url(), previewPath };
    fs.appendFileSync("artifacts/timings.txt", `${s.key}\texpress\t${ms}ms\n`);
    expect(ms).toBeLessThan(60_000);
  });
}

for (const s of SECTORS) {
  test(`preview ${s.key}: desktop + mobile navigation`, async ({ browser }) => {
    const { previewPath } = created[s.key];
    for (const vp of [{ name: "desktop", viewport: { width: 1440, height: 900 } }, { name: "mobile", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
      const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const res = await page.goto(previewPath);
      expect(res!.status()).toBe(200);
      expect(res!.headers()["x-robots-tag"]).toContain("noindex");
      await expect(page.getByTestId("demo-banner")).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, "horizontal overflow").toBeLessThanOrEqual(1);
      await scrollAll(page);
      await page.screenshot({ path: `${SHOTS}/${s.key}-${vp.name}-home.png`, fullPage: true });

      // collection → product
      await page.goto(`${previewPath}/collections/all`);
      await expect(page.locator(".fs-card").first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/${s.key}-${vp.name}-collection.png` });
      await page.locator("a.fs-card").first().click();
      await expect(page).toHaveURL(/\/products\//);
      await scrollAll(page);
      await page.screenshot({ path: `${SHOTS}/${s.key}-${vp.name}-product.png`, fullPage: true });
      const add = page.getByRole("button", { name: /aggiungi|add to cart/i });
      if (await add.isEnabled()) {
        await add.click();
        await page.goto(`${previewPath}/cart`);
        await expect(page.getByRole("button", { name: /checkout|cassa|procedi/i })).toBeDisabled();
      }
      // search
      await page.goto(`${previewPath}/search?q=${encodeURIComponent(s.products.split(" ")[0])}`);
      await expect(page.locator(".fs-card").first()).toBeVisible();
      if (vp.name === "mobile") await page.screenshot({ path: `${SHOTS}/${s.key}-mobile-search.png` });
      await ctx.close();
    }
  });
}

test("no invented prices: product without price shows no amount", async ({ page }) => {
  const { previewPath } = created.furniture;
  await page.goto(`${previewPath}/products/tavolo-rovere-200`);
  await expect(page.locator("h1")).toContainText("Tavolo Rovere 200");
  await expect(page.locator(".fs-price").first()).not.toContainText("€");
});

test("editor saves a new version without regeneration", async ({ page, request }) => {
  await login(page);
  await page.goto(created.beauty.projectUrl);
  await page.locator('input[name="color_primary"]').fill("#1d4e89");
  await page.getByRole("button", { name: "Salva nuova versione" }).click();
  await expect(page.getByText("Modifiche salvate come nuova versione")).toBeVisible();
  const html = await (await request.get(created.beauty.previewPath)).text();
  expect(html).toContain("#1d4e89");
});

test("QA with real browser screenshots", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);
  for (const key of ["fashion", "food"]) {
    await page.goto(created[key].projectUrl);
    await page.getByRole("button", { name: "Esegui QA" }).click();
    await expect(page.getByText(/Punteggio \d+/)).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(/browser: ok/)).toBeVisible();
    await expect(page.locator('img[alt="desktop home"]')).toBeVisible();
    // six Commercial QA dimensions + ready-to-send gate (placeholder images ⇒ never ready)
    for (const dim of ["Functional QA", "Visual QA", "Brand Coherence QA", "Copywriting QA", "Commercial QA", "Shopify Compatibility QA"]) await expect(page.locator("#qa h3", { hasText: dim })).toBeVisible();
    await expect(page.getByTestId("ready-to-send")).toContainText("Non pronta per l’invio al cliente");
    await expect(page.getByTestId("ready-to-send")).toContainText("immagini segnaposto");
    await expect(page.getByText("Punteggi automatici = indicatori, non garanzie")).toBeVisible();
    const txt = await page.locator("#qa").innerText();
    fs.appendFileSync("artifacts/qa.txt", `${key}\n${txt}\n\n`);
  }
});

test("human visual review: recorded per version, still not ready with placeholder images", async ({ page }) => {
  await login(page);
  await page.goto(created.fashion.projectUrl);
  const review = page.locator("#review");
  await review.getByLabel("Nota del revisore (obbligatoria)").fill("Hero da rivedere: immagini segnaposto");
  await review.getByRole("button", { name: "Richiede modifiche" }).click();
  await expect(page.locator("#review")).toContainText("Richiede modifiche v");
  await expect(page.getByTestId("ready-to-send")).toContainText("richiede modifiche");
  // approval needs every check + a note
  for (const box of await page.locator('#review input[name="checks"]').all()) await box.check();
  await page.locator("#review").getByLabel("Nota del revisore (obbligatoria)").fill("Verificate home, collezione e prodotto su desktop e mobile");
  await page.locator("#review").getByRole("button", { name: "Approva" }).click();
  await expect(page.locator("#review")).toContainText("Approvata v");
  // the human review alone is not enough: placeholder images keep it not ready to send
  await expect(page.getByTestId("ready-to-send")).toContainText("Non pronta per l’invio al cliente");
  await expect(page.getByTestId("ready-to-send")).toContainText("immagini segnaposto");
});

test("export bundle contains a complete Shopify theme", async ({ page }) => {
  await login(page);
  await page.goto(created.fashion.projectUrl);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Pacchetto completo (.zip)" }).click()]);
  const buf = fs.readFileSync((await dl.path())!);
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files);
  expect(names.some((n) => n.endsWith("products.csv"))).toBe(true);
  expect(names.some((n) => n.endsWith(".zip"))).toBe(true);
  const theme = await JSZip.loadAsync(await zip.file(names.find((n) => n.endsWith(".zip"))!)!.async("nodebuffer"));
  const tn = Object.keys(theme.files);
  for (const f of ["layout/theme.liquid", "templates/index.json", "templates/product.json", "config/settings_schema.json", "locales/it.default.json", "sections/main-product.liquid"]) expect(tn).toContain(f);
  fs.writeFileSync("artifacts/fashion-bundle.zip", buf);
});

test("sales assets: blocked without sender/price list, and not approvable until ready to send", async ({ page }) => {
  await login(page);
  await page.goto(created.fashion.projectUrl);
  await page.getByRole("button", { name: "Prepara materiali" }).click();
  await expect(page.getByText("Mittente non configurato")).toBeVisible();
  await page.goto("/dashboard/settings");
  await page.getByLabel("Nome e cognome").fill("Operatore Prova");
  await page.getByLabel("Attività").fill("Studio di prova (inventato)");
  await page.getByLabel("Email").fill("prova@example.test");
  await page.getByRole("button", { name: "Salva mittente" }).click();
  await expect(page).toHaveURL(/saved=1/);
  await expect(page.getByLabel("Email")).toHaveValue("prova@example.test");
  await page.locator('textarea[name="prices"]').fill("Store Shopify fashion | 1500 | Tema personalizzato; Caricamento 30 prodotti");
  await page.getByRole("button", { name: "Salva listino" }).click();
  await expect(page.locator('textarea[name="prices"]')).toHaveValue(/Store Shopify fashion \| 1500/);
  await page.goto(created.fashion.projectUrl);
  await page.getByRole("button", { name: "Prepara materiali" }).click();
  await expect(page.locator("#sales pre")).toContainText("Operatore Prova");
  await expect(page.locator("#sales pre")).toContainText(created.fashion.previewPath);
  await expect(page.locator("#sales")).not.toContainText("Mittente non configurato");
  await page.locator("#sales").screenshot({ path: `${SHOTS}/fashion-sales.png` });
  await expect(page.locator("#sales")).toContainText("Non pronta per l’invio al cliente");
  await page.goto("/dashboard/sales");
  // placeholder images ⇒ not "ready to send" ⇒ no selectable materials, nothing exported for outreach
  await expect(page.getByLabel(/Nota di approvazione/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Approva selezionati" })).toBeVisible();
  await expect(page.locator('input[name="ids"]:not([disabled])')).toHaveCount(0);
  await expect(page.getByText(/Non pronta per l’invio al cliente/).first()).toBeVisible();
  const csv = await (await page.request.get("/api/handoff")).text();
  expect(csv).toContain("nome;fonte;sito");
  expect(csv).not.toContain("Atelier Nebbia");
});

test("batch: dedup + worker processes the queue", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);
  await page.goto("/dashboard/batch");
  await page.locator('textarea[name="lines"]').fill("Pelletteria Demo Uno; leather-accessories\nPelletteria Demo Uno; leather-accessories\nCalzature Demo Due; footwear");
  await page.getByRole("button", { name: "Metti in coda" }).click();
  await expect(page.getByText(/In coda: 2 · duplicati ignorati: 1/)).toBeVisible();
  const t0 = Date.now();
  await page.getByRole("button", { name: "Esegui worker" }).click();
  await expect(page.getByText(/Worker eseguito/)).toBeVisible({ timeout: 170_000 });
  fs.appendFileSync("artifacts/timings.txt", `batch-2\tworker(generate+qa+sales)\t${Date.now() - t0}ms\n`);
  await page.goto("/dashboard/projects");
  await expect(page.getByRole("link", { name: "Pelletteria Demo Uno" })).toBeVisible();
});

test("large image upload is resized in the browser and used in the preview", async ({ page, request }) => {
  const sharp = (await import("sharp")).default;
  const big = await sharp({ create: { width: 3200, height: 2400, channels: 3, background: { r: 120, g: 40, b: 60 } } }).png({ compressionLevel: 0 }).toBuffer();
  fs.writeFileSync("artifacts/big-test.png", big);
  expect(big.length).toBeGreaterThan(4_500_000);
  await login(page);
  await page.goto("/dashboard/new");
  await page.getByLabel("Nome del brand").fill("Maglificio Immagine (prova)");
  await page.getByLabel("Settore (facoltativo, altrimenti rilevato)").selectOption("fashion");
  await page.locator('input[name="images"]').setInputFiles("artifacts/big-test.png");
  await expect(page.getByText(/1 immagini, \d+\.\d MB/)).toBeVisible();
  await page.locator('select[name="imageKind"]').selectOption("lifestyle");
  await page.locator('input[name="rights"]').check();
  await page.locator('select[name="assetPolicy"]').selectOption("brand-owned-demo");
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await expect(page).toHaveURL(/\/dashboard\/projects\//);
  const preview = (await page.locator("section code").first().textContent())!.trim();
  const html = await (await request.get(preview)).text();
  const m = html.match(/\/api\/assets\/([0-9a-f-]{36})/);
  expect(m, "uploaded image used in preview").toBeTruthy();
  const img = await request.get(m![0]);
  expect(img.status()).toBe(200);
  const meta = await sharp(await img.body()).metadata();
  expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1600);
});

test("presentation page for the prospect", async ({ page }) => {
  const pres = created.jewelry.previewPath.replace("/p/", "/presenta/");
  await page.goto(pres);
  await expect(page.getByTestId("concept-note")).toContainText("non ufficiale");
  await expect(page.locator("h1")).toContainText("Oro di Mare");
  await expect(page.locator('iframe[title^="Anteprima desktop"]')).toHaveAttribute("src", created.jewelry.previewPath);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.screenshot({ path: `${SHOTS}/presentation-desktop.png`, fullPage: true });
});

test("revoked link stops working", async ({ page, request }) => {
  await login(page);
  await page.goto(created.jewelry.projectUrl);
  await page.getByRole("button", { name: "Revoca link" }).click();
  await expect(page.getByRole("button", { name: "Crea link" })).toBeVisible();
  expect((await request.get(created.jewelry.previewPath)).status()).toBe(404);
  expect((await request.get(created.jewelry.previewPath.replace("/p/", "/presenta/"))).status()).toBe(404);
});

test("Design Engine brand kit: import from the dashboard, brand identity in the preview, idempotent re-import", async ({ page }) => {
  // Real envelope written by `fsde export store-factory` for a fictional benchmark brand.
  const kitPath = "tests/fixtures/brandkit/quaderno-sila.json";
  const logo = "artifacts/kit-logo.svg";
  fs.writeFileSync(logo, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><rect width="240" height="60" fill="#c4532f"/><circle cx="30" cy="30" r="14" fill="#f6fbfa"/></svg>`);
  await login(page);
  await page.goto("/dashboard/new");
  const form = page.getByTestId("brand-kit-form");
  await form.locator('input[name="kitFile"]').setInputFiles(kitPath);
  await form.locator('input[name="kitLogo"]').setInputFiles(logo);
  await form.locator('input[name="kitLogoRights"]').check();
  await form.getByRole("button", { name: "Importa il brand kit" }).click();
  await expect(page).toHaveURL(/\/dashboard\/projects\/[0-9a-f-]{36}\?kit=created/);
  const projectUrl = page.url().split("?")[0];
  const panel = page.getByTestId("brand-kit-panel");
  await expect(panel).toContainText("quaderno-sila");
  await expect(panel).toContainText("brand dimostrativo");
  await expect(panel).toContainText("#c4532f");
  const previewPath = (await page.locator("section code").first().textContent())!.trim();

  // the preview wears the kit: ground, ink and action colour, the uploaded logo, no invented catalogue
  await page.goto(previewPath);
  const root = page.locator(".fs-root");
  const css = await root.evaluate((el) => { const s = getComputedStyle(el); return { bg: s.getPropertyValue("--fs-bg").trim(), text: s.getPropertyValue("--fs-text").trim(), primary: s.getPropertyValue("--fs-primary").trim(), heading: s.getPropertyValue("--fs-font-heading") }; });
  expect(css).toMatchObject({ bg: "#f6fbfa", text: "#1c3b33", primary: "#c4532f" });
  expect(css.heading).toContain("Newsreader");
  await expect(page.getByTestId("logo").locator("img")).toHaveAttribute("alt", "Il Quaderno di Sila");
  await expect(page.getByTestId("demo-banner")).toBeVisible();
  const body = await page.locator("main").innerText();
  expect(body).not.toMatch(/Tone of voice|Personalità|\d+[.,]\d{2}\s?€|€\s?\d/);
  // keyboard: the first Tab lands on a visible skip link
  await page.keyboard.press("Tab");
  const skip = page.locator(".fs-skip");
  await expect(skip).toBeFocused();
  expect((await skip.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(previewPath);
  await scrollAll(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/brand-kit-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });

  // the same kit again: same project, nothing regenerated
  await page.goto("/dashboard/new");
  await page.getByTestId("brand-kit-form").locator('input[name="kitFile"]').setInputFiles(kitPath);
  await page.getByTestId("brand-kit-form").getByRole("button", { name: "Importa il brand kit" }).click();
  await expect(page).toHaveURL(new RegExp(`${projectUrl.split("/").pop()}\\?kit=unchanged`));

  // a file that is not a brand kit is refused without creating a project
  const res = await page.request.post("/api/brand-kit", { data: { schema: "altro.v1", data: {} } });
  expect(res.status()).toBe(422);
});

test("new store form: readable errors, Instagram link alone is enough", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/new");
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await expect(page.getByTestId("form-error")).toContainText("Inserisci almeno il sito web del brand");
  await page.goto("/dashboard/new");
  await page.locator('input[name="url"]').fill("non un sito");
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await expect(page.getByTestId("form-error")).toContainText("non sembra un indirizzo web valido");
  await page.goto("/dashboard/new");
  await page.locator('input[name="socials"]').fill("instagram.com/prova_solo_ig");
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await page.waitForURL(/projects\/[0-9a-f-]{36}/);
  await expect(page.locator("h1")).toContainText("prova_solo_ig");
});
