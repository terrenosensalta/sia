import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const configPath = path.join(rootDir, "config", "fuentes.json");
const historialPath = path.join(rootDir, "data", "historial-fuentes.json");
const noticiasDir = path.join(rootDir, "noticias");
const publicDataDir = path.join(rootDir, "public", "data");
const fuentesImgDir = path.join(rootDir, "public", "assets", "img", "fuentes");

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SaltaIA/2.0";

const CATEGORY_IMAGES = {
  Salta: "assets/img/salta-capital.jpg",
  "Política": "assets/img/politica-argentina.jpg",
  "Economía": "assets/img/economia-salta.jpg",
  "Tecnología e IA": "assets/img/tecnologia-ia.jpg",
  Sociedad: "assets/img/cultura-salta.jpg",
  Deportes: "assets/img/deportes-salta.jpg",
};

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function decodeEntities(str = "") {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&mdash;|&ndash;/g, "—")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(text = "") {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 68);
}

function normalizeUrl(raw = "") {
  try {
    const u = new URL(raw);
    u.hash = "";
    for (const p of [...u.searchParams.keys()]) {
      if (p.startsWith("utm_") || p === "fbclid" || p === "gclid") u.searchParams.delete(p);
    }
    return u.toString().replace(/\/+$/, "");
  } catch {
    return raw.trim();
  }
}

function detectCategory(text = "", fallback = "Salta") {
  const t = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/\b(futbol|river|boca|seleccion|central norte|gimnasia y tiro|juventud antoniana|deporte|deportes|torneo|goles|partido|tenis|basquet|mundial|campeonato)\b/.test(t)) {
    return "Deportes";
  }
  if (/\b(inteligencia artificial|tecnologia|software|startup|openai|gemini|robot|ciberseguridad|satelite|aplicacion)\b/.test(t)) {
    return "Tecnología e IA";
  }
  if (/\b(dolar|inflacion|economia|bcra|banco|bancos|tarifa|nafta|litio|mineria|impuesto|salario|paritaria|mercado|exportacion|precios|pbi|fmi|efectivo|vencimientos|deuda)\b/.test(t)) {
    return "Economía";
  }
  if (/\b(milei|saenz|diputado|diputados|senador|congreso|legislatura|eleccion|elecciones|gobierno|ministro|intendente|decreto|politica|presidencia|gobernador)\b/.test(t)) {
    return "Política";
  }
  if (/\b(salta|oran|tartagal|cafayate|metan|guemes|rosario de lerma|rosario de la frontera|cerrillos|vaqueros|san lorenzo|valles calchaquies|saeta|edet|aguas del norte|la poma|anta)\b/.test(t)) {
    return "Salta";
  }
  if (/\b(policial|accidente|choque|robo|detenido|escuela|salud|hospital|clima|alerta|tormenta|cultura|festival|musica|vecino|alimentos|digestion|patrimonio|arquitecto|sacerdote)\b/.test(t)) {
    return "Sociedad";
  }
  return fallback || "Salta";
}

async function readDecodedText(res) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const buf = Buffer.from(await res.arrayBuffer());
  if (ct.includes("iso-8859-1") || ct.includes("latin1") || ct.includes("windows-1252")) {
    return new TextDecoder("windows-1252").decode(buf);
  }
  const utf8 = new TextDecoder("utf-8").decode(buf);
  if (utf8.includes("\uFFFD")) {
    return new TextDecoder("windows-1252").decode(buf);
  }
  return utf8;
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8",
        "Accept-Language": "es-AR,es;q=0.9,en;q=0.7",
      },
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function extractImageFromBlock(block = "") {
  const patterns = [
    /<media:content[^>]+url=["']([^"']+)["']/i,
    /<media:thumbnail[^>]+url=["']([^"']+)["']/i,
    /<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image/i,
    /<enclosure[^>]+type=["']image[^>]+url=["']([^"']+)["']/i,
    /<img[^>]+src=["'](https?:\/\/[^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = block.match(re);
    if (m && m[1] && !m[1].includes("pixel") && !m[1].includes("logo")) {
      return decodeEntities(m[1]);
    }
  }
  return "";
}

function parseRssItems(xml, sourceName) {
  const items = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const getTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
      return m ? decodeEntities(m[1]) : "";
    };
    let titulo = getTag("title");
    if (titulo.includes(" - ") && sourceName) {
      const idx = titulo.lastIndexOf(" - ");
      if (idx > 20) titulo = titulo.slice(0, idx).trim();
    }
    const link = getTag("link") || getTag("guid");
    const description = getTag("description") || getTag("content:encoded");
    const pubDate = getTag("pubDate") || getTag("dc:date") || new Date().toISOString();
    const imagen = extractImageFromBlock(block);
    if (titulo && titulo.length >= 18 && link.startsWith("http")) {
      items.push({ titulo, link, description, pubDate, imagen });
    }
  }
  return items;
}

function extractMeta(html, prop) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i");
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i");
  const m = html.match(re1) || html.match(re2);
  return m ? decodeEntities(m[1]) : "";
}

async function scrapeFromHomepage(fuente, limit) {
  const results = [];
  try {
    const res = await fetchWithTimeout(fuente.web);
    if (!res.ok) return results;
    const html = await readDecodedText(res);
    const baseUrl = new URL(fuente.web);
    const linkRe = /<a\b[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const seen = new Set();
    const candidates = [];
    let m;
    while ((m = linkRe.exec(html)) !== null) {
      let href = m[1].trim();
      if (!href || href.startsWith("javascript:") || href.startsWith("mailto:")) continue;
      try {
        href = new URL(href, baseUrl).toString();
      } catch {
        continue;
      }
      if (!href.includes(baseUrl.hostname.replace(/^www\./, ""))) continue;
      const pathParts = new URL(href).pathname.split("/").filter(Boolean);
      if (pathParts.length < 2) continue;
      if (/\.(jpg|jpeg|png|webp|svg|pdf|xml|css|js)$/i.test(href)) continue;
      if (/\/(tag|tags|categoria|category|autor|author|contacto|buscar|search|page)\//i.test(href)) continue;

      const text = decodeEntities(m[2]);
      const norm = normalizeUrl(href);
      if (!seen.has(norm) && text.length >= 26 && text.length <= 180) {
        seen.add(norm);
        candidates.push({ link: norm, anchorTitle: text });
      }
    }

    for (const cand of candidates.slice(0, limit * 2)) {
      if (results.length >= limit) break;
      try {
        const artRes = await fetchWithTimeout(cand.link, 9000);
        if (!artRes.ok) continue;
        const artHtml = await readDecodedText(artRes);
        const ogTitle = extractMeta(artHtml, "og:title") || cand.anchorTitle;
        const ogDesc = extractMeta(artHtml, "og:description") || extractMeta(artHtml, "description") || "";
        const ogImg = extractMeta(artHtml, "og:image") || "";
        const pubDate =
          extractMeta(artHtml, "article:published_time") ||
          extractMeta(artHtml, "og:updated_time") ||
          new Date().toISOString();

        const cleanTitle = ogTitle.replace(/\s*[-|–]\s*(HolaSalta|Qué Pasa Salta|InformateSalta|Infobae).*$/i, "").trim();
        if (cleanTitle.length >= 20) {
          results.push({
            titulo: cleanTitle,
            link: cand.link,
            description: ogDesc,
            pubDate,
            imagen: ogImg,
          });
        }
      } catch {
        // Ignore single article timeout
      }
    }
  } catch (err) {
    console.warn(`  [scrape] ${fuente.nombre}: ${err.message}`);
  }
  return results;
}

async function fetchGoogleNewsFallback(fuente, limit) {
  try {
    const domain = new URL(fuente.web).hostname.replace(/^www\./, "");
    const gUrl = `https://news.google.com/rss/search?q=site:${encodeURIComponent(domain)}&hl=es-419&gl=AR&ceid=AR:es-419`;
    const res = await fetchWithTimeout(gUrl);
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml, fuente.nombre).slice(0, limit * 2);
  } catch {
    return [];
  }
}

async function fetchSourceItems(fuente) {
  // 1. Try direct RSS feeds
  for (const rssUrl of fuente.rss || []) {
    try {
      const res = await fetchWithTimeout(rssUrl);
      if (!res.ok) continue;
      const xml = await readDecodedText(res);
      if (!xml.includes("<item")) continue;
      const items = parseRssItems(xml, fuente.nombre);
      if (items.length > 0) {
        console.log(`  [RSS OK] ${fuente.nombre} (${rssUrl}) -> ${items.length} ítems`);
        return items;
      }
    } catch {
      // Try next RSS URL
    }
  }

  // 2. Fallback: scrape homepage + og tags
  const scraped = await scrapeFromHomepage(fuente, Math.max(fuente.maxItems || 3, 4));
  if (scraped.length > 0) {
    console.log(`  [WEB OK] ${fuente.nombre} -> ${scraped.length} ítems`);
    return scraped;
  }

  // 3. Fallback: Google News site:domain
  const gnews = await fetchGoogleNewsFallback(fuente, Math.max(fuente.maxItems || 3, 4));
  if (gnews.length > 0) {
    console.log(`  [GNEWS OK] ${fuente.nombre} -> ${gnews.length} ítems`);
    return gnews;
  }

  console.warn(`  [SIN DATOS] ${fuente.nombre}`);
  return [];
}

async function enrichImageIfMissing(item) {
  if (item.imagen) return item.imagen;
  if (!item.link || item.link.includes("news.google.com")) return "";
  try {
    const res = await fetchWithTimeout(item.link, 8000);
    if (!res.ok) return "";
    const html = await readDecodedText(res);
    return extractMeta(html, "og:image") || "";
  } catch {
    return "";
  }
}

async function downloadImageLocal(imgUrl, slug, fallbackRelPath) {
  if (!imgUrl || !imgUrl.startsWith("http")) return fallbackRelPath;
  try {
    fs.mkdirSync(fuentesImgDir, { recursive: true });
    const res = await fetchWithTimeout(imgUrl, 10000);
    if (!res.ok) return fallbackRelPath;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) return fallbackRelPath;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 4000) return fallbackRelPath;

    let ext = ".jpg";
    if (contentType.includes("png")) ext = ".png";
    else if (contentType.includes("webp")) ext = ".webp";

    const filename = `${slug}${ext}`;
    fs.writeFileSync(path.join(fuentesImgDir, filename), buf);
    return `assets/img/fuentes/${filename}`;
  } catch {
    return fallbackRelPath;
  }
}

function buildCuratedArticle(item, fuente, localImage, categoria, slug) {
  const nowIso = new Date().toISOString();
  const parsedDate = item.pubDate ? new Date(item.pubDate) : new Date();
  const fecha = Number.isNaN(parsedDate.getTime()) ? nowIso : parsedDate.toISOString();

  const rawDesc = (item.description || "").trim();
  const bajada =
    rawDesc.length >= 40 && !rawDesc.toLowerCase().startsWith(item.titulo.slice(0, 28).toLowerCase())
      ? rawDesc.slice(0, 240).replace(/\s+\S*$/, "") + (rawDesc.length > 240 ? "…" : "")
      : `Cobertura destacada de ${categoria} relevada desde ${fuente.nombre} para la edición automática de Salta IA.`;

  const titularPlaca =
    item.titulo.length > 105 ? item.titulo.slice(0, 102).replace(/\s+\S*$/, "") + "…" : item.titulo;

  return {
    slug,
    titulo: item.titulo,
    titularPlaca,
    bajada,
    categoria,
    autor: `Redacción Salta IA · vía ${fuente.nombre}`,
    fuenteNombre: fuente.nombre,
    fuenteUrl: item.link,
    fecha,
    tiempoLectura: "2 min",
    destacada: false,
    imagen: localImage,
    placa: `placas/generadas/${slug}.png`,
    epigrafe: `Fuente original: ${fuente.nombre}. Recopilación automática de Salta IA.`,
    resumenIA: [
      `Tema destacado en ${categoria}: ${titularPlaca}.`,
      `Información relevada automáticamente desde ${fuente.nombre}.`,
      "Placa gráfica generada en formato 1080×1080 lista para difusión y archivo web.",
    ],
    contenido: [
      bajada,
      {
        tipo: "subtitulo",
        texto: `Seguimiento desde ${fuente.nombre}`,
      },
      `Esta noticia fue detectada y curada por el sistema automático de Salta IA a partir del monitoreo continuo de ${fuente.nombre}.`,
      `Nota original completa en ${fuente.nombre}: ${item.link}`,
    ],
    etiquetas: [categoria, fuente.nombre, "Salta IA", "Automatización"].slice(0, 4),
  };
}

function loadHistorial() {
  try {
    return JSON.parse(fs.readFileSync(historialPath, "utf8"));
  } catch {
    return { urls: [], slugs: [], ultimaEjecucion: null };
  }
}

function saveHistorial(historial) {
  fs.mkdirSync(path.dirname(historialPath), { recursive: true });
  fs.writeFileSync(historialPath, JSON.stringify(historial, null, 2), "utf8");
}

function syncPublicData(config, panelItems) {
  fs.mkdirSync(publicDataDir, { recursive: true });
  const allFiles = fs.readdirSync(noticiasDir).filter((f) => f.endsWith(".json"));
  const allNews = allFiles
    .map((f) => JSON.parse(fs.readFileSync(path.join(noticiasDir, f), "utf8")))
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  fs.writeFileSync(
    path.join(publicDataDir, "noticias.json"),
    JSON.stringify({ actualizado: new Date().toISOString(), noticias: allNews }, null, 2),
    "utf8"
  );

  // Merge existing panel-placas.json with newly created items
  const panelPath = path.join(publicDataDir, "panel-placas.json");
  let existingPanel = { items: [] };
  try {
    existingPanel = JSON.parse(fs.readFileSync(panelPath, "utf8"));
  } catch {
    // ignore
  }

  const bySlug = new Map();
  for (const it of existingPanel.items || []) bySlug.set(it.slug, it);
  for (const it of panelItems) bySlug.set(it.slug, it);

  const merged = [...bySlug.values()].sort(
    (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
  );

  fs.writeFileSync(
    panelPath,
    JSON.stringify(
      {
        actualizado: new Date().toISOString(),
        fuentes: config.fuentes,
        totalPlacas: merged.length,
        items: merged,
      },
      null,
      2
    ),
    "utf8"
  );

  return { totalPortal: allNews.length, totalPanel: merged.length };
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const maxTotal = Number(args.limit || config.limitePorCorrida || 10);

  fs.mkdirSync(noticiasDir, { recursive: true });
  const historial = loadHistorial();
  const seenUrls = new Set(historial.urls || []);
  const seenSlugs = new Set(historial.slugs || []);

  // Also register existing slugs from noticias/
  for (const f of fs.readdirSync(noticiasDir).filter((x) => x.endsWith(".json"))) {
    try {
      const obj = JSON.parse(fs.readFileSync(path.join(noticiasDir, f), "utf8"));
      if (obj.slug) seenSlugs.add(obj.slug);
    } catch {
      // ignore
    }
  }

  const activeSources = config.fuentes.filter((f) => f.activo);
  console.log(`Monitoreando ${activeSources.length} fuentes (meta: ${maxTotal} noticias nuevas)...`);

  // Fetch all active sources first
  const sourceBuckets = [];
  for (const fuente of activeSources) {
    const items = await fetchSourceItems(fuente);
    const fresh = items.filter((it) => {
      const norm = normalizeUrl(it.link);
      const sl = slugify(it.titulo);
      return !seenUrls.has(norm) && !seenSlugs.has(sl);
    });
    sourceBuckets.push({ fuente, items: fresh, taken: 0 });
  }

  // Round-robin across sources so all 4 portals are evenly represented
  const createdPanelItems = [];
  let madeProgress = true;
  while (createdPanelItems.length < maxTotal && madeProgress) {
    madeProgress = false;
    for (const bucket of sourceBuckets) {
      if (createdPanelItems.length >= maxTotal) break;
      const next = bucket.items.shift();
      if (!next) continue;
      madeProgress = true;

      const normUrl = normalizeUrl(next.link);
      const slug = slugify(next.titulo);
      if (seenUrls.has(normUrl) || seenSlugs.has(slug)) continue;

      const categoria = detectCategory(
        `${next.titulo} ${next.description}`,
        bucket.fuente.categoriaDefault
      );
      const fallbackImg = CATEGORY_IMAGES[categoria] || "assets/img/salta-capital.jpg";
      const remoteImg = await enrichImageIfMissing(next);
      const localImg = await downloadImageLocal(remoteImg, slug, fallbackImg);

      const article = buildCuratedArticle(next, bucket.fuente, localImg, categoria, slug);
      if (createdPanelItems.length < 2) article.destacada = true;

      const datePrefix = article.fecha.slice(0, 10);
      const filePath = path.join(noticiasDir, `${datePrefix}-${slug}.json`);
      fs.writeFileSync(filePath, JSON.stringify(article, null, 2), "utf8");

      seenUrls.add(normUrl);
      seenSlugs.add(slug);
      bucket.taken++;

      createdPanelItems.push({
        slug,
        titulo: article.titulo,
        titularPlaca: article.titularPlaca,
        bajada: article.bajada,
        categoria: article.categoria,
        fuente: bucket.fuente.nombre,
        fuenteId: bucket.fuente.id,
        fuenteUrl: article.fuenteUrl,
        fecha: article.fecha,
        imagen: article.imagen,
        placa: article.placa,
        estado: "publicada",
      });

      console.log(`  [+] [${bucket.fuente.nombre}] (${categoria}) ${article.titulo}`);
    }
  }

  historial.urls = [...seenUrls].slice(-500);
  historial.slugs = [...seenSlugs].slice(-500);
  historial.ultimaEjecucion = new Date().toISOString();
  saveHistorial(historial);

  const stats = syncPublicData(config, createdPanelItems);
  console.log(
    `Listo: ${createdPanelItems.length} noticias nuevas recopiladas. Portal: ${stats.totalPortal} | Panel de placas: ${stats.totalPanel}.`
  );
}

run().catch((err) => {
  console.error("Error fatal en recopilar-noticias:", err);
  process.exit(1);
});
