import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const panelPath = path.join(rootDir, "public", "data", "panel-placas.json");
const placasDir = path.join(rootDir, "public", "placas", "generadas");
const logoWhitePath = path.join(rootDir, "public", "assets", "logo-sia-white.svg");

const force = process.argv.includes("--force");

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
  ].filter(Boolean);

  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error(
    "No se encontró Edge/Chrome/Chromium para renderizar placas. Define CHROME_PATH o instala Chromium."
  );
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateBadge(iso) {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
      .format(new Date(iso))
      .toUpperCase()
      .replace(/\./g, "");
  } catch {
    return "ACTUALIDAD";
  }
}

function toDataUri(filePath) {
  if (!fs.existsSync(filePath)) return "";
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : ext === ".svg"
          ? "image/svg+xml"
          : "image/jpeg";
  const b64 = fs.readFileSync(filePath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

function buildPlacaHtml(item, logoDataUri, photoDataUri) {
  const title = item.titularPlaca || item.titulo || "";
  const titleSize = title.length > 88 ? 46 : title.length > 62 ? 54 : 62;
  const bajada = (item.bajada || "").slice(0, 145) + ((item.bajada || "").length > 145 ? "…" : "");
  const cat = (item.categoria || "SALTA").toUpperCase();
  const dateLabel = formatDateBadge(item.fecha);
  const fuente = item.fuente || "Salta IA";

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px;
    height: 1080px;
    overflow: hidden;
    background: #0b0c10;
    font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
    color: #ffffff;
  }
  .placa {
    position: relative;
    width: 1080px;
    height: 1080px;
    overflow: hidden;
    background: #0b0c10;
  }
  .bg-photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: contrast(1.06) saturate(1.05);
    transform: scale(1.02);
  }
  .scrim {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg,
        rgba(11, 12, 16, 0.72) 0%,
        rgba(11, 12, 16, 0.18) 32%,
        rgba(11, 12, 16, 0.52) 55%,
        rgba(11, 12, 16, 0.94) 80%,
        rgba(11, 12, 16, 0.99) 100%);
  }
  .top-stripe {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 12px;
    background: linear-gradient(90deg, #ff3b30 0%, #f50538 60%, #ff7a59 100%);
    z-index: 5;
  }
  .header {
    position: absolute;
    top: 46px;
    left: 56px;
    right: 56px;
    z-index: 4;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .logo {
    height: 54px;
    width: auto;
    filter: drop-shadow(0 4px 16px rgba(0, 0, 0, 0.55));
  }
  .date-pill {
    padding: 10px 20px;
    border-radius: 999px;
    background: rgba(11, 12, 16, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.22);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #e2e8f0;
  }
  .content {
    position: absolute;
    left: 56px;
    right: 56px;
    bottom: 52px;
    z-index: 4;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .badge-row {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .cat-badge {
    display: inline-block;
    padding: 10px 22px;
    border-radius: 10px;
    background: linear-gradient(90deg, #ff3b30 0%, #f50538 100%);
    font-size: 20px;
    font-weight: 800;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    box-shadow: 0 10px 28px rgba(245, 5, 56, 0.42);
  }
  .source-tag {
    padding: 10px 18px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.12);
    border: 1px solid rgba(255, 255, 255, 0.24);
    font-size: 18px;
    font-weight: 700;
    color: #f1f5f9;
  }
  h1 {
    font-size: ${titleSize}px;
    line-height: 1.1;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #ffffff;
    text-shadow: 0 4px 24px rgba(0, 0, 0, 0.65);
  }
  .bajada {
    font-size: 25px;
    line-height: 1.38;
    color: #cbd5e1;
    font-weight: 500;
    max-width: 940px;
  }
  .footer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 20px;
    border-top: 1px solid rgba(255, 255, 255, 0.2);
    font-size: 20px;
    font-weight: 700;
    color: #94a3b8;
  }
  .footer-bar strong {
    color: #ffffff;
    letter-spacing: 0.04em;
  }
  .accent-dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #ff3b30;
    margin-right: 10px;
  }
</style>
</head>
<body>
  <div class="placa">
    <div class="top-stripe"></div>
    ${photoDataUri ? `<img class="bg-photo" src="${photoDataUri}" alt="" />` : ""}
    <div class="scrim"></div>

    <div class="header">
      ${logoDataUri ? `<img class="logo" src="${logoDataUri}" alt="Salta IA" />` : `<div style="font-size:34px;font-weight:900;">SALTA IA</div>`}
      <div class="date-pill">${escapeHtml(dateLabel)}</div>
    </div>

    <div class="content">
      <div class="badge-row">
        <span class="cat-badge">${escapeHtml(cat)}</span>
        <span class="source-tag">Vía ${escapeHtml(fuente)}</span>
      </div>
      <h1>${escapeHtml(title)}</h1>
      ${bajada ? `<p class="bajada">${escapeHtml(bajada)}</p>` : ""}
      <div class="footer-bar">
        <span><span class="accent-dot"></span><strong>SALTA IA</strong> · Noticias Automatizadas</span>
        <span>terrenosensalta.github.io/sia</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function main() {
  if (!fs.existsSync(panelPath)) {
    console.log("No existe public/data/panel-placas.json todavía.");
    return;
  }

  const panel = JSON.parse(fs.readFileSync(panelPath, "utf8"));
  const items = panel.items || [];
  if (items.length === 0) {
    console.log("No hay noticias en el panel para generar placas.");
    return;
  }

  fs.mkdirSync(placasDir, { recursive: true });
  const browser = findBrowser();
  const logoDataUri = toDataUri(logoWhitePath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "salta-ia-placas-"));
  const profileDir = path.join(tmpDir, "profile");

  let rendered = 0;
  try {
    for (const item of items) {
      const outFile = path.join(placasDir, `${item.slug}.png`);
      if (!force && fs.existsSync(outFile)) continue;

      const imgAbs = path.join(rootDir, "public", item.imagen || "assets/img/salta-capital.jpg");
      const photoDataUri = toDataUri(imgAbs);
      const htmlPath = path.join(tmpDir, `${item.slug}.html`);
      fs.writeFileSync(htmlPath, buildPlacaHtml(item, logoDataUri, photoDataUri), "utf8");

      const args = [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        `--user-data-dir=${profileDir}`,
        `--screenshot=${outFile}`,
        "--window-size=1080,1080",
        "--force-device-scale-factor=1",
        pathToFileURL(htmlPath).toString(),
      ];

      execFileSync(browser, args, { stdio: "ignore", timeout: 25000 });
      if (fs.existsSync(outFile)) {
        rendered++;
        console.log(`  [PLACA OK] public/placas/generadas/${item.slug}.png`);
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`Generación de placas finalizada: ${rendered} placas nuevas renderizadas.`);
}

main();
