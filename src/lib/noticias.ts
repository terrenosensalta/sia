import type { CollectionEntry } from "astro:content";

export type NoticiaEntry = CollectionEntry<"noticias">;
export type NoticiaData = NoticiaEntry["data"];

export const CATEGORIAS = [
  "Todas",
  "Salta",
  "Política",
  "Economía",
  "Tecnología e IA",
  "Sociedad",
  "Deportes",
] as const;

export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base : `${base}/`;
  const cleanPath = path.replace(/^\/+/, "");
  return `${cleanBase}${cleanPath}`;
}

export function articleHref(slug: string): string {
  return withBase(`articulos/${slug}/`);
}

export function formatFecha(isoDate: string, long = false): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      day: "numeric",
      month: long ? "long" : "short",
      year: "numeric",
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export function sortNoticias(entries: NoticiaEntry[]): NoticiaData[] {
  return entries
    .map((e) => e.data)
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
}
