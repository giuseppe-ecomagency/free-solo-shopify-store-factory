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
  await page.getByLabel("Password").fill(PW);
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
  await page.getByLabel("Password").fill("sbagliata");
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page.getByText("Password errata")).toBeVisible();
  await login(page);
  const w = await request.get("/api/worker", { headers: { authorization: "Bearer e2e-cron-secret" } });
  expect(w.status()).toBe(200);
});

test("generator form: invalid input comes back to the form with a readable reason", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/new");
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await expect(page).toHaveURL(/\/dashboard\/new\?error=/);
  await expect(page.getByTestId("form-error")).toContainText("Indicare almeno il sito web oppure il nome del brand");
  await page.getByLabel("Sito web del brand").fill("ftp://esempio.test"); // a URL for the browser, not a website for the server
  await page.getByRole("button", { name: "Genera anteprima" }).click();
  await expect(page.getByTestId("form-error")).toContainText("Sito web non valido");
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
    // delivery path: generated + link active, the single next action is the QA
    await expect(page.getByTestId("path-count")).toHaveText("2 di 7 passi");
    await expect(page.getByTestId("path-next")).toContainText("Esegui il QA");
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
    // delivery path: QA done, next action = what to fix (placeholder images), not the human review yet
    await expect(page.getByTestId("path-count")).toHaveText("3 di 7 passi");
    await expect(page.getByTestId("path-next")).toContainText("Vedi cosa correggere");
    const txt = await page.locator("#qa").innerText();
    fs.appendFileSync("artifacts/qa.txt", `${key}\n${txt}\n\n`);
  }
});

test("projects list: path column (N/7 + next step link), 'Da fare adesso' filter, sort by progress, no horizontal scroll", async ({ page }) => {
  await login(page);
  await page.goto("/dashboard/projects?view=list");
  const row = (key: string) => page.locator("tbody tr", { hasText: SECTORS.find((x) => x.key === key)!.name.split(" (")[0] });
  // QA done with placeholder images ⇒ 3/7, the link goes where the project page button goes
  for (const key of ["fashion", "food"]) {
    await expect(row(key).getByTestId("path-cell-count")).toHaveText("3/7");
    await expect(row(key).getByTestId("path-cell-next")).toHaveText("Vedi cosa correggere");
    await expect(row(key).getByTestId("path-cell-next")).toHaveAttribute("href", `${new URL(created[key].projectUrl).pathname}#qa`);
  }
  // generated + link, QA never run ⇒ 2/7
  for (const key of ["beauty", "jewelry", "furniture"]) {
    await expect(row(key).getByTestId("path-cell-count")).toHaveText("2/7");
    await expect(row(key).getByTestId("path-cell-next")).toHaveText("Esegui il QA");
  }
  await expect(page.getByTestId("path-cell")).toHaveCount(5);
  // sort by progress, both directions
  await page.getByLabel("Ordina").selectOption("advanced");
  await page.getByRole("button", { name: "Applica" }).click();
  await expect(page).toHaveURL(/sort=advanced/);
  await expect(page.getByTestId("path-cell-count").first()).toHaveText("3/7");
  await expect(page.getByTestId("path-cell-count").last()).toHaveText("2/7");
  await page.goto("/dashboard/projects?view=list&sort=todo");
  await expect(page.getByTestId("path-cell-count").first()).toHaveText("2/7");
  // every project waits for the operator ⇒ the filter keeps all five and says so
  await expect(page.getByTestId("filter-todo-count")).toHaveText("5");
  await page.getByTestId("filter-todo").click();
  await expect(page).toHaveURL(/todo=1/);
  await expect(page.getByTestId("filter-todo")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid="path-cell"][data-attention="operator"]')).toHaveCount(5);
  // the column stays inside the page at tablet and phone width
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(row("fashion").getByTestId("path-cell-next")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `horizontal scroll at ${width}px`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/projects-list-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  // grid view (default) shows the same cell on every card
  await page.goto("/dashboard/projects");
  await expect(page.getByTestId("path-cell")).toHaveCount(5);
  const card = page.locator("article", { hasText: "Atelier Nebbia" });
  await expect(card.getByTestId("path-cell-count")).toHaveText("3/7");
  // the link lands on the right section of the project
  await card.getByTestId("path-cell-next").click();
  await expect(page).toHaveURL(new RegExp(`${new URL(created.fashion.projectUrl).pathname}#qa$`));
  await expect(page.locator("#qa")).toBeInViewport();
  await expect(page.getByTestId("path-next")).toContainText("Vedi cosa correggere");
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

test("revoked link stops working", async ({ page, request }) => {
  await login(page);
  await page.goto(created.jewelry.projectUrl);
  await page.getByRole("button", { name: "Revoca link" }).click();
  await expect(page.getByRole("button", { name: "Crea link" })).toBeVisible();
  expect((await request.get(created.jewelry.previewPath)).status()).toBe(404);
});
