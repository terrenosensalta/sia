import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const noticiasDir = path.join(rootDir, "noticias");
const publicDataDir = path.join(rootDir, "public", "data");

const FEEDS = [
  {
    categoria: "Salta",
    imagen: "assets/img/salta-capital.jpg",
    url: "https://news.google.com/rss/search?q=Salta+Argentina&hl=es-419&gl=AR&ceid=AR:es-419",
    limit: 3,
  },
  {
    categoria: "Política",
    imagen: "assets/img/politica-argentina.jpg",
    url: "https://news.google.com/rss/search?q=Politica+Salta+OR+Argentina&hl=es-419&gl=AR&ceid=AR:es-419",
    limit: 2,
  },
  {
    categoria: "Economía",
    imagen: "assets/img/politica-argentina.jpg",
    url: "https://news.google.com/rss/search?q=Economia+Argentina+OR+Salta&hl=es-419&gl=AR&ceid=AR:es-419",
    limit: 2,
  },
  {
    categoria: "Tecnología e IA",
    imagen: "assets/img/tecnologia-ia.jpg",
    url: "https://news.google.com/rss/search?q=Inteligencia+Artificial+Argentina&hl=es-419&gl=AR&ceid=AR:es-419",
    limit: 2,
  },
  {
    categoria: "Deportes",
    imagen: "assets/img/deportes-salta.jpg",
    url: "https://news.google.com/rss/search?q=Deportes+Salta+OR+Futbol+Argentina&hl=es-419&gl=AR&ceid=AR:es-419",
    limit: 1,
  },
];

function decodeEntities(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 68);
}

function parseRssItems(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const getTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
      return m ? decodeEntities(m[1]) : "";
    };
    const rawTitle = getTag("title");
    const source = getTag("source") || "Google News Argentina";
    const cleanTitle = rawTitle.includes(" - ")
      ? rawTitle.slice(0, rawTitle.lastIndexOf(" - ")).trim()
      : rawTitle;

    items.push({
      titulo: cleanTitle,
      fuente: source,
      link: getTag("link"),
      pubDate: getTag("pubDate"),
      description: getTag("description"),
    });
  }
  return items;
}

async function run() {
  fs.mkdirSync(noticiasDir, { recursive: true });
  fs.mkdirSync(publicDataDir, { recursive: true });

  let created = 0;

  for (const feed of FEEDS) {
    try {
      const res = await fetch(feed.url, {
        headers: { "User-Agent": "SaltaIA-NewsBot/1.0 (+https://salta-ia.github.io)" },
      });
      if (!res.ok) {
        console.warn(`Feed ${feed.categoria} devolvió HTTP ${res.status}`);
        continue;
      }
      const xml = await res.text();
      const items = parseRssItems(xml).slice(0, feed.limit);

      for (const item of items) {
        if (!item.titulo) continue;
        const pub = item.pubDate ? new Date(item.pubDate) : new Date();
        const isoDate = Number.isNaN(pub.getTime()) ? new Date().toISOString() : pub.toISOString();
        const datePrefix = isoDate.slice(0, 10);
        const slug = slugify(item.titulo);
        const filePath = path.join(noticiasDir, `${datePrefix}-${slug}.json`);

        const bajada =
          item.description && item.description.length > 35 && !item.description.startsWith(item.titulo.slice(0, 25))
            ? item.description.slice(0, 220)
            : `Actualidad de ${feed.categoria} relevada desde ${item.fuente} para lectores de Salta y el Norte Argentino.`;

        const article = {
          slug,
          titulo: item.titulo,
          bajada,
          categoria: feed.categoria,
          autor: `Redacción Salta IA · vía ${item.fuente}`,
          fecha: isoDate,
          tiempoLectura: "2 min",
          destacada: created < 3,
          imagen: feed.imagen,
          epigrafe: `Fuente original: ${item.fuente} (Google News Argentina).`,
          resumenIA: [
            `Tema central en ${feed.categoria}: ${item.titulo}.`,
            `Información relevada en tiempo real desde ${item.fuente} vía Google News Argentina.`,
            "Seguimiento editorial actualizado para la audiencia de Salta IA.",
          ],
          contenido: [
            bajada,
            {
              tipo: "subtitulo",
              texto: "Contexto y seguimiento",
            },
            `Esta cobertura forma parte del monitoreo automatizado de Google News Argentina integrado en Salta IA. La noticia fue publicada originalmente por ${item.fuente}.`,
            item.link ? `Enlace de referencia en Google News: ${item.link}` : "",
          ].filter(Boolean),
          etiquetas: [feed.categoria, "Argentina", "Google News", item.fuente].slice(0, 4),
        };

        fs.writeFileSync(filePath, JSON.stringify(article, null, 2), "utf8");
        created++;
      }
    } catch (err) {
      console.warn(`Error leyendo feed ${feed.categoria}:`, err.message);
    }
  }

  // Also sync public/data/noticias.json for the Placas generator
  const allFiles = fs.readdirSync(noticiasDir).filter((f) => f.endsWith(".json"));
  const allNews = allFiles
    .map((f) => JSON.parse(fs.readFileSync(path.join(noticiasDir, f), "utf8")))
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  fs.writeFileSync(
    path.join(publicDataDir, "noticias.json"),
    JSON.stringify({ actualizado: new Date().toISOString(), noticias: allNews }, null, 2),
    "utf8"
  );

  console.log(`Google News AR OK: ${created} noticias importadas. Total en portal: ${allNews.length}.`);
}

run();
