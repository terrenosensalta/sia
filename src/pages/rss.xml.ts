import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { sortNoticias } from "../lib/noticias";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const GET: APIRoute = async ({ site }) => {
  const entries = await getCollection("noticias");
  const noticias = sortNoticias(entries).slice(0, 20);
  const base = (site?.toString() || "https://salta-ia.github.io").replace(/\/+$/, "");

  const items = noticias
    .map(
      (n) => `    <item>
      <title>${escapeXml(n.titulo)}</title>
      <link>${escapeXml(`${base}/articulos/${n.slug}/`)}</link>
      <guid>${escapeXml(`${base}/articulos/${n.slug}/`)}</guid>
      <pubDate>${new Date(n.fecha).toUTCString()}</pubDate>
      <category>${escapeXml(n.categoria)}</category>
      <description>${escapeXml(n.bajada)}</description>
    </item>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Salta IA</title>
    <link>${escapeXml(base)}</link>
    <description>Noticias de Salta y el NOA con resúmenes y análisis potenciados por Inteligencia Artificial.</description>
    <language>es-ar</language>
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
