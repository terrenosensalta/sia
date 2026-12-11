import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const noticiasDir = path.join(rootDir, "noticias");
const publicDataDir = path.join(rootDir, "public", "data");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith("--")) {
      const name = key.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args[name] = true;
      } else {
        args[name] = next;
        i++;
      }
    }
  }
  return args;
}

function slugify(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

const args = parseArgs(process.argv.slice(2));

if (args.titulo) {
  const now = new Date();
  const datePrefix = now.toISOString().slice(0, 10);
  const slug = args.slug || slugify(args.titulo);
  const article = {
    slug,
    titulo: args.titulo,
    bajada: args.bajada || "",
    categoria: args.categoria || "Salta",
    autor: args.autor || "Redacción Salta IA",
    fecha: now.toISOString(),
    tiempoLectura: args.tiempo || "3 min",
    destacada: Boolean(args.destacada),
    imagen: args.imagen || "assets/img/portada-salta-ia.svg",
    epigrafe: args.epigrafe || "",
    resumenIA: args.resumen ? String(args.resumen).split("|").map((s) => s.trim()).filter(Boolean) : [],
    contenido: args.contenido ? String(args.contenido).split("|").map((s) => s.trim()).filter(Boolean) : [],
    etiquetas: args.etiquetas ? String(args.etiquetas).split(",").map((s) => s.trim()).filter(Boolean) : ["Salta"],
  };

  fs.mkdirSync(noticiasDir, { recursive: true });
  const filePath = path.join(noticiasDir, `${datePrefix}-${slug}.json`);
  fs.writeFileSync(filePath, JSON.stringify(article, null, 2), "utf8");
  console.log(`Noticia creada: ${filePath}`);
}

// Sync public/data/noticias.json for Placas generator
fs.mkdirSync(publicDataDir, { recursive: true });
const allNews = fs
  .readdirSync(noticiasDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(noticiasDir, f), "utf8")))
  .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

fs.writeFileSync(
  path.join(publicDataDir, "noticias.json"),
  JSON.stringify({ actualizado: new Date().toISOString(), noticias: allNews }, null, 2),
  "utf8"
);

execSync("npm run build", { cwd: rootDir, stdio: "inherit" });

if (args.push) {
  const msg = args.mensaje || (args.titulo ? `Publica: ${args.titulo}` : "Actualiza noticias de Salta IA");
  execSync("git add -A", { cwd: rootDir, stdio: "inherit" });
  execSync(`git commit -m "${msg.replace(/"/g, '\\"')}"`, { cwd: rootDir, stdio: "inherit" });
  execSync("git push", { cwd: rootDir, stdio: "inherit" });
  console.log("Cambios enviados a GitHub. GitHub Pages desplegará automáticamente en ~1 minuto.");
}
