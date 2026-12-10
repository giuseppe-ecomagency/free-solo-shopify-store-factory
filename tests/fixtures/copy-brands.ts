/**
 * Brand DNAs for the Sartorial Copy Engine tests — DATI INVENTATI, solo per test.
 * Nessuna di queste attività esiste. Cover fashion, food, beauty, jewelry, furniture, luxury/value,
 * craft, tech, toys, with and without facts.
 */
import { BrandDNA, type Locale } from "@/lib/schema/store";

const P = (kind: "verified" | "inferred" = "verified") => ({ kind, source: "manual", confidence: 0.9 });

export interface BrandSpec {
  name: string;
  industry: string;
  description?: string;
  tagline?: string;
  positioning?: "value" | "mid" | "premium" | "luxury";
  subsector?: string;
  locale?: Locale;
  products?: { title: string; description?: string; productType?: string }[];
}

export function makeDna(b: BrandSpec): BrandDNA {
  return BrandDNA.parse({
    version: 1,
    name: { value: b.name, prov: P() },
    tagline: b.tagline ? { value: b.tagline, prov: P() } : undefined,
    description: b.description ? { value: b.description, prov: P() } : undefined,
    language: { value: b.locale ?? "it", prov: P() },
    industry: { value: b.industry, prov: P("inferred") },
    subsector: b.subsector ? { value: b.subsector, prov: P("inferred") } : undefined,
    positioning: b.positioning ? { value: b.positioning, prov: P("inferred") } : undefined,
    hasEcommerce: { value: "unknown", prov: P("inferred") },
    createdAt: "2026-01-01T00:00:00.000Z",
  });
}

export const COPY_BRANDS: BrandSpec[] = [
  // fashion
  { name: "Atelier Nebbia", industry: "fashion", subsector: "luxury", positioning: "luxury", description: "Atelier Nebbia: abbigliamento donna sartoriale, capispalla in lana e cashmere, collezioni stagionali in edizione limitata. Ogni capo è tagliato a mano nel nostro laboratorio." },
  { name: "Corte Lino", industry: "fashion", positioning: "premium", description: "Camicie e abiti in lino da Prato, cuciti a mano in piccoli lotti." },
  { name: "Strada 9", industry: "fashion", subsector: "streetwear", positioning: "value", description: "Felpe, t-shirt e jeans per tutti i giorni." },
  { name: "Ritrovo Vintage", industry: "fashion", subsector: "vintage", description: "Giacche e cappotti vintage selezionati a Bologna." },
  { name: "Piccoli Passi", industry: "fashion", subsector: "kids" },
  { name: "Maison Velaria", industry: "luxury", positioning: "luxury", description: "Abiti da sera in seta, su misura, dal nostro atelier di Milano." },
  // food
  { name: "Bottega Ulivo Antico", industry: "food", description: "Olio extravergine di oliva, conserve e pasta artigianale dalla Calabria. Prodotti tipici e box regalo." },
  { name: "Forno Santa Lucia", industry: "food", description: "Panettoni e biscotti a lievitazione naturale, dal nostro forno di Lecce, dal 1987." },
  { name: "Mielerie Alte", industry: "food", positioning: "value", description: "Miele e confetture dalle Dolomiti." },
  { name: "Caffè Gentile", industry: "food" },
  // beauty
  { name: "Lumea Skin Lab", industry: "skincare", description: "Skincare essenziale: sieri, creme viso e detergenti delicati per pelli sensibili. Formule semplici, routine in tre passaggi.", products: [{ title: "Siero idratante acido ialuronico" }] },
  { name: "Saponeria Aurora", industry: "beauty", description: "Saponi con burro di karité e calendula, fatti a mano in Umbria." },
  { name: "Neve Cosmetics Lab", industry: "beauty", positioning: "value" },
  // jewelry
  { name: "Oro di Mare Gioielli", industry: "jewelry", description: "Gioielleria artigianale: anelli, collane e orecchini in argento 925 e oro 18kt ispirati al mare." },
  { name: "Filo d'Ombra", industry: "jewelry", positioning: "luxury", description: "Bracciali e ciondoli in oro, incisi a mano a Firenze." },
  { name: "Luce Minuta", industry: "jewelry" },
  // furniture
  { name: "Legnoforma Design", industry: "furniture", description: "Arredamento su misura e complementi d'arredo in legno massello: tavoli, sedie, illuminazione per la casa." },
  { name: "Casa Rovere", industry: "furniture", positioning: "premium", description: "Tavoli e librerie in rovere dalla Brianza." },
  { name: "Spazio Uno", industry: "furniture", positioning: "value" },
  // craft / other
  { name: "Ceramiche Tellus", industry: "artisan", description: "Piatti, tazze e vasi in ceramica, decorati a mano a Deruta." },
  { name: "Volt Garage", industry: "electronics", description: "Audio e accessori per smartphone." },
  { name: "Trottola", industry: "toys", description: "Giocattoli in legno per bambini." },
  // english locale
  { name: "Harbour & Loom", industry: "fashion", locale: "en", description: "Knitwear in merino wool, made in small batches in Scotland." },
  { name: "Ember Candle Co", industry: "artisan", locale: "en", description: "Candles in soy wax, hand-poured in small batches." },
];
