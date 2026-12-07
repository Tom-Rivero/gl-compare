// Captures de la fiche Play Store : chaque capture brute de assets/store/screenshots/raw/<langue>/ est
// réduite sous une légende (titre + sous-titre) sur fond orange, et écrite dans assets/store/screenshots/<langue>/
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const DIR = fileURLToPath(new URL("../assets/store/screenshots/", import.meta.url));
const W = 1080, H = 1920, TOP = 500, MARGIN = 60, RADIUS = 48;
const ACCENT = "#ec6b2d"; // = --accent de css/style.css
const FONT = "Segoe UI, Arial, sans-serif";

const CAPTIONS = {
  en: {
    "01-comparator": ["Enter your meet in seconds", "Body weight, SQ+BP, deadlift range"],
    "02-ranking": ["Live GL points ranking", "Four scenarios, best to worst case"],
    "03-table": ["The deadlift you need to win", "Against every competitor"],
    "04-warmup": ["Warm-up alerts, screen off", "Timed back from your first attempt"],
    "05-referee": ["Every referee card explained", "Red, blue, yellow, lift by lift"],
    "06-checklist": ["Never forget your gear", "Ready-made meet bag checklist"],
    "07-ranking-dark": ["Light or dark theme", "Works offline, no account"],
  },
  fr: {
    "01-comparator": ["Ta compétition en quelques secondes", "Poids, SQ+BP, plage de deadlift"],
    "02-ranking": ["Classement aux points GL en direct", "Quatre scénarios, du meilleur au pire"],
    "03-table": ["Le deadlift qu'il te faut pour gagner", "Face à chaque concurrent"],
    "04-warmup": ["Alertes avant chaque série", "Même écran éteint"],
    "05-referee": ["Chaque carton expliqué", "Rouge, bleu, jaune, mouvement par mouvement"],
    "06-checklist": ["N'oublie rien dans ton sac", "Checklist de compétition toute prête"],
    "07-ranking-dark": ["Thème clair ou sombre", "Hors connexion, sans compte"],
  },
  es: {
    "01-comparator": ["Tu competición en segundos", "Peso, SQ+BP, rango de peso muerto"],
    "02-ranking": ["Clasificación GL en directo", "Cuatro escenarios, del mejor al peor"],
    "03-table": ["El peso muerto que necesitas para ganar", "Frente a cada rival"],
    "04-warmup": ["Alertas de calentamiento", "Incluso con la pantalla apagada"],
    "05-referee": ["Cada tarjeta explicada", "Roja, azul, amarilla, movimiento a movimiento"],
    "06-checklist": ["No olvides nada en la bolsa", "Checklist de competición lista"],
    "07-ranking-dark": ["Tema claro u oscuro", "Sin conexión, sin cuenta"],
  },
};

const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
// Une ligne si le titre tient, sinon deux lignes de longueurs proches (pas de mot seul en dessous)
// shortcut: mesure en caractères, pas à la largeur rendue ; à revoir si une légende déborde
const wrap = (text, max) => {
  if (text.length <= max) return [text];
  const words = text.split(" ");
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  return splits.reduce((a, b) => Math.max(...b.map(s => s.length)) < Math.max(...a.map(s => s.length)) ? b : a);
};

const caption = (title, sub) => {
  const lines = wrap(title, 22);
  console.assert(lines.every(l => l.length <= 24), `Titre trop long pour deux lignes : ${title}`);
  const size = 80, lh = 92, subSize = 44;
  const y0 = (TOP - lines.length * lh - subSize - 30) / 2 + size;
  const tspans = lines.map((l, i) => `<tspan x="${W / 2}" y="${y0 + i * lh}">${esc(l)}</tspan>`).join("");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${TOP}">
    <text text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${size}" fill="#fff">${tspans}</text>
    <text x="${W / 2}" y="${y0 + (lines.length - 1) * lh + 30 + subSize}" text-anchor="middle" font-family="${FONT}"
      font-size="${subSize}" fill="#fff" fill-opacity=".9">${esc(sub)}</text></svg>`);
};

const shotH = H - TOP - MARGIN, shotW = Math.round(shotH * W / H);
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${shotW}" height="${shotH}">
  <rect width="${shotW}" height="${shotH}" rx="${RADIUS}" fill="#000"/></svg>`);

for (const [lang, shots] of Object.entries(CAPTIONS)) {
  mkdirSync(DIR + lang, { recursive: true });
  for (const [name, [title, sub]] of Object.entries(shots)) {
    const shot = await sharp(`${DIR}raw/${lang}/${name}.png`).resize(shotW, shotH)
      .composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    await sharp({ create: { width: W, height: H, channels: 3, background: ACCENT } })
      .composite([{ input: caption(title, sub), top: 0, left: 0 }, { input: shot, top: TOP, left: Math.round((W - shotW) / 2) }])
      .png().toFile(`${DIR}${lang}/${name}.png`);
  }
}
console.log("Captures légendées prêtes dans assets/store/screenshots/<langue>/");
