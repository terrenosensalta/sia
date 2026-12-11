import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const bloqueContenido = z.union([
  z.string(),
  z.object({
    tipo: z.enum(["subtitulo", "cita", "parrafo"]),
    texto: z.string(),
  }),
]);

const noticias = defineCollection({
  loader: glob({ pattern: "**/*.json", base: "./noticias" }),
  schema: z.object({
    slug: z.string(),
    titulo: z.string(),
    bajada: z.string(),
    categoria: z.string(),
    autor: z.string(),
    fecha: z.string(),
    tiempoLectura: z.string().default("3 min"),
    destacada: z.boolean().default(false),
    imagen: z.string(),
    epigrafe: z.string().optional().default(""),
    resumenIA: z.array(z.string()).default([]),
    contenido: z.array(bloqueContenido).default([]),
    etiquetas: z.array(z.string()).default([]),
  }),
});

export const collections = { noticias };
