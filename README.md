# Salta IA — Portal de Noticias

Portal digital de noticias de Salta y el Norte Argentino con resúmenes generados con Inteligencia Artificial, modo claro/oscuro, buscador en vivo, páginas SEO individuales por noticia, RSS y despliegue automático en **GitHub Pages**.

## Cómo publicar una noticia nueva

### Opción 1: Directamente desde este chat
Solo dime: *"Publicá esta noticia en Salta IA: [texto o datos]"* y se creará el archivo en `noticias/`, se compilará el portal y se subirá a GitHub automáticamente.

### Opción 2: Desde la terminal
```bash
node scripts/publicar.mjs \
  --titulo "Título de la noticia" \
  --bajada "Resumen corto para la portada" \
  --categoria "Salta" \
  --resumen "Punto clave 1|Punto clave 2|Punto clave 3" \
  --contenido "Primer párrafo.|Segundo párrafo." \
  --etiquetas "Salta,Actualidad" \
  --push
```

### Opción 3: Editando un archivo JSON
1. Crea un archivo en `noticias/YYYY-MM-DD-mi-noticia.json`.
2. Ejecuta `npm run build`.
3. Haz `git add -A && git commit -m "Nueva noticia" && git push`.

Cada `push` a la rama `main` dispara automáticamente GitHub Actions y actualiza el portal en línea en menos de 1 minuto.
