import { INCREMENTS, DEFAULT_INCREMENT, toKg, fromKg, weightClass, result, deadlifts, deadliftToBeat, rank } from "./calc.js";
import { LIFTS, defaultWarmup, initWarmup } from "./warmup-page.js";
import { initReferee } from "./referee-page.js";
import { defaultChecklist, mergeChecklist } from "./checklist.js";
import { initChecklist } from "./checklist-page.js";
import { $, num, esc, nf } from "./util.js";
import { t, setLang, translatePage } from "./i18n.js";
import { setTheme } from "./theme.js";
import { initAlerts } from "./alerts-native.js";
import { initInstall } from "./install.js";
import { comparisonDone } from "./review-native.js";

// Pas de zoom : Safari iOS ignore user-scalable=no et touch-action pour le pincement,
// on bloque donc ses gestes, et Ctrl + molette / pavé tactile sur ordinateur
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("wheel", e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

const STORE_KEY = "gl-compare-v3";
const OLD_STORE_KEY = "gl-compare-v2";
const COLORS = 8;
const FIELDS = ["bw", "st", "lo", "hi"];
const TABS = { "": "home", "#echauffement": "warmupPage", "#arbitrage": "refereePage", "#checklist": "checklistPage" };
const PAGES = { ...TABS, "#parametres": "settingsPage" };

const defaultState = () => ({
  settings: { sex: "M", equipment: "classic", event: "sbd", unit: "kg", step: 2.5, mode: "gl", scenario: "min", lang: "auto", theme: "auto" },
  profiles: [0, 1, 2].map(color => ({ name: "", bw: "", st: "", lo: "240", hi: "270", color })),
  warmup: defaultWarmup(),
  checklist: defaultChecklist(),
});

let state = load();
const alerts = initAlerts(state, save);
const warmup = initWarmup(state, () => {
  save();
  alerts.schedule();
});
const referee = initReferee();
const checklist = initChecklist(state, save);

// --- Formatage ---
const fmtGl = v => nf(v, 2, 2);
const fmtW = v => nf(v, 2);
const clsLabel = cls => `${cls.label.replace("-", "−")} kg`;
// Nom affiché quand le champ est vide (suit la langue choisie)
const defaultName = i => i ? t("competitor", { n: i }) : t("me");
const colorVars = color => `--c:var(--c${color});--c-soft:var(--c${color}-soft)`;
// Bench only : pas de sous-total, la plage porte sur la barre de bench ; tk() choisit le texte adapté
const isBench = () => state.settings.event === "bench";
const tk = (key, params) => {
  const bench = isBench() && t(key + ".bench", params);
  return bench && bench !== key + ".bench" ? bench : t(key, params); // sans variante bench : texte commun
};
const fields = () => isBench() ? FIELDS.filter(f => f !== "st") : FIELDS;
// Initiale affichée dans la pastille de l'athlète (numéro du concurrent si le nom est vide)
const initial = (name, i) => name.trim() ? name.trim()[0].toUpperCase() : i ? String(i) : t("me")[0];

// --- Lecture des profils ---
// Renvoie null si le profil est incomplet
function parse(p, i) {
  const s = state.settings;
  const bw = num(p.bw), st = isBench() ? 0 : num(p.st), lo = num(p.lo), hi = num(p.hi);
  if (!(bw > 0) || !(st >= 0) || !Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return {
    i,
    name: p.name.trim() || defaultName(i),
    color: p.color,
    bw, st,
    lo: Math.min(lo, hi),
    hi: Math.max(lo, hi),
    dls: deadlifts(lo, hi, s.step),
    cls: weightClass(toKg(bw, s.unit), s.sex),
  };
}

// En mode total, on ne se compare qu'aux athlètes de la même catégorie
const comparable = (a, b) => state.settings.mode === "gl" || a.cls.label === b.cls.label;

// --- Rendu ---
function renderSettings() {
  const s = state.settings;
  ["sex", "equipment", "event", "unit", "mode", "scenario", "lang", "theme"].forEach(id => $(id).value = s[id]);
  $("scenario").querySelectorAll("option").forEach(o => o.textContent = tk("scenario." + o.value));
  $("scenario").setAttribute("aria-label", tk("scenario.aria"));
  $("step").innerHTML = INCREMENTS[s.unit].map(v => `<option value="${v}">${nf(v)} ${s.unit}</option>`).join("");
  $("step").value = s.step;
}

function renderProfiles() {
  const u = state.settings.unit;
  $("profiles").innerHTML = state.profiles.map((p, i) => `
    <div class="profile" data-i="${i}" style="${colorVars(p.color)}">
      <div class="profile-head">
        <span class="avatar" id="av${i}" aria-hidden="true">${esc(initial(p.name, i))}</span>
        <div class="who">
          <input class="name" data-f="name" value="${esc(p.name)}" placeholder="${esc(defaultName(i))}" aria-label="${esc(t("name.aria", { n: i + 1 }))}">
          <span class="badge" id="cls${i}"></span>
        </div>
        ${i ? `<button class="remove" type="button" data-remove aria-label="${esc(t("remove.aria", { name: p.name.trim() || defaultName(i) }))}">×</button>` : ""}
      </div>
      <div class="fields${isBench() ? " three" : ""}">
        ${fields().map(f => `<label>${tk("f." + f)} (${u})
          <input data-f="${f}" type="number" inputmode="decimal" step="any" min="0" value="${esc(p[f])}">
        </label>`).join("")}
      </div>
    </div>`).join("");
}

function renderSummary() {
  const text = id => $(id).selectedOptions[0].textContent;
  $("summaryLine").innerHTML = [text("sex"), text("equipment"), text("event"), t("summary.step", { v: text("step") }), text("mode")]
    .map(s => `<span class="chip">${esc(s)}</span>`).join("");
}

function renderResults() {
  renderSummary();
  const ps = state.profiles.map(parse).filter(Boolean);
  state.profiles.forEach((p, i) => {
    const pp = ps.find(x => x.i === i);
    $("cls" + i).textContent = pp ? clsLabel(pp.cls) : "";
    $("av" + i).textContent = initial(p.name, i);
  });
  renderHint();
  renderTable(ps);
  renderRanking(ps);
}

function renderHint() {
  $("hint").innerHTML = `${t("hint." + state.settings.mode)} ${tk("hint.common", {
    dotOpp: `<span class="dot" style="--c:var(--muted)"></span>`,
    dotMe: `<span class="dot" style="--c:var(--c${state.profiles[0].color})"></span>`,
  })}`;
}

function cell(p, opps, dl) {
  if (dl == null) return `<td style="${colorVars(p.color)}"></td>`;
  const s = state.settings;
  const r = result(p.st + dl, p.bw, s);
  const needs = opps.map(o => {
    const n = deadliftToBeat(r, o, s);
    if (!Number.isFinite(n)) return "";
    let style = "", cls = "need";
    if (n > o.hi) style = `background:var(--c${p.color}-soft);color:var(--c${p.color})`;
    else if (n <= o.lo) style = `background:var(--c${o.color}-soft);color:var(--c${o.color})`;
    if (style) cls += " decided";
    return `<span class="${cls}" style="${style}" title="${esc(tk("need.title", { name: o.name, v: fmtW(n), u: s.unit }))}"><span class="dot" style="${colorVars(o.color)}"></span>≥ ${fmtW(n)}</span>`;
  }).join("");
  const [main, sub] = s.mode === "gl"
    ? [fmtGl(r.gl), t("total", { v: fmtW(r.total) })]
    : [fmtW(r.total), `${fmtGl(r.gl)} GL`];
  return `<td style="${colorVars(p.color)}">
    <div class="dl">${tk("lift.short")} ${fmtW(dl)}</div>
    <div class="main">${main}</div>
    <div class="sub">${sub}</div>
    <div class="needs">${needs}</div>
  </td>`;
}

function renderTable(ps) {
  const s = state.settings;
  $("table").style.minWidth = `${Math.max(1, ps.length) * 108}px`;
  $("head").innerHTML = ps.map(p => `<th style="${colorVars(p.color)}">${esc(p.name)}${s.mode === "total" ? `<small>${clsLabel(p.cls)}</small>` : ""}</th>`).join("");
  if (!ps.length) {
    $("rows").innerHTML = `<tr><td class="empty">${tk("empty")}</td></tr>`;
    return;
  }
  const me = ps[0].i === 0 ? ps[0] : null;
  const opponents = p => {
    if (!me) return [];
    if (p === me) return ps.filter(o => o !== me && comparable(me, o));
    return comparable(p, me) ? [me] : [];
  };
  const rows = Math.max(...ps.map(p => p.dls.length));
  let html = "";
  for (let r = 0; r < rows; r++) html += "<tr>" + ps.map(p => cell(p, opponents(p), p.dls[r])).join("") + "</tr>";
  $("rows").innerHTML = html;
}

function renderRanking(ps) {
  const s = state.settings;
  const me = ps[0]?.i === 0 ? ps[0] : null;
  const entries = ps.filter(p => p.dls.length).map(p => {
    const high = s.scenario === "max"
      || (s.scenario === "best" && p === me)
      || (s.scenario === "worst" && p !== me);
    const dl = high ? p.dls[p.dls.length - 1] : p.dls[0];
    return { ...p, dl, total: p.st + dl };
  });
  $("ranking").hidden = entries.length < 2;
  if (entries.length < 2) return;

  $("rankingBody").innerHTML = rank(entries, s).map(g => `
    ${g.cls ? `<h3>${clsLabel(g.cls)}</h3>` : ""}
    <ol>${g.rows.map(r => {
      const [main, sub] = s.mode === "gl"
        ? [fmtGl(r.gl), t("total", { v: fmtW(r.total) })]
        : [`${fmtW(r.total)} ${s.unit}`, `${fmtGl(r.gl)} GL`];
      return `<li class="${r.i === 0 ? "me" : ""}" style="${colorVars(r.color)}">
        <span class="place">${String(r.place).padStart(2, "0")}</span>
        <span class="avatar" aria-hidden="true">${esc(initial(state.profiles[r.i].name, r.i))}</span>
        <span class="rtext"><span class="rname">${esc(r.name)}</span><small>${tk("lift.short")} ${fmtW(r.dl)} · ${sub}</small></span>
        <span class="rval">${main}</span>
      </li>`;
    }).join("")}</ol>`).join("");
}

// --- Actions ---
function changeUnit(unit) {
  const from = state.settings.unit;
  const convert = (v, decimals) => {
    const n = num(v);
    return Number.isFinite(n) ? String(+fromKg(toKg(n, from), unit).toFixed(decimals)) : v;
  };
  state.profiles.forEach(p => {
    p.bw = convert(p.bw, 2);
    ["st", "lo", "hi"].forEach(f => p[f] = convert(p[f], 1));
  });
  LIFTS.forEach(lift => {
    const l = state.warmup.lifts[lift];
    l.opener = convert(l.opener, 1);
    l.sets.forEach(set => set.load = convert(set.load, 1));
  });
  state.settings.unit = unit;
  state.settings.step = DEFAULT_INCREMENT[unit];
}

// Couleur la moins utilisée, pour distinguer les athlètes
function nextColor() {
  const used = Array(COLORS).fill(0);
  state.profiles.forEach(p => used[p.color % COLORS]++);
  return used.indexOf(Math.min(...used));
}

function addProfile() {
  const first = state.profiles[0];
  state.profiles.push({ name: "", bw: "", st: "", lo: first.lo, hi: first.hi, color: nextColor() });
  renderProfiles();
  renderResults();
  save();
  document.querySelector(`.profile[data-i="${state.profiles.length - 1}"] [data-f="bw"]`).focus();
}

// --- Stockage ---
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
}

function load() {
  const base = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (saved?.profiles?.length) {
      const settings = { ...base.settings, ...saved.settings };
      if (!INCREMENTS[settings.unit]?.includes(settings.step)) Object.assign(settings, base.settings);
      const warmup = { ...base.warmup, ...saved.warmup };
      warmup.lifts = { ...base.warmup.lifts, ...saved.warmup?.lifts };
      // Les anciens noms par défaut (« Moi », « Concurrent n ») laissent place au nom traduit
      const profiles = saved.profiles.map((p, i) => p.name === (i ? `Concurrent ${i}` : "Moi") ? { ...p, name: "" } : p);
      return { settings, profiles, warmup, checklist: mergeChecklist(saved.checklist) };
    }
    // Reprise des données de la version précédente (3 profils A, B, C)
    const old = JSON.parse(localStorage.getItem(OLD_STORE_KEY));
    if (old) {
      base.profiles = ["A", "B", "C"].map((s, color) => ({
        name: old["name" + s] || "",
        bw: old["bw" + s] ?? "",
        st: old["st" + s] ?? "",
        lo: old["dlMin" + s] ?? "",
        hi: old["dlMax" + s] ?? "",
        color,
      }));
    }
  } catch (e) {}
  return base;
}

// --- Événements ---
["sex", "equipment", "mode", "scenario"].forEach(id => $(id).addEventListener("change", e => {
  state.settings[id] = e.target.value;
  renderResults();
  save();
}));
$("event").addEventListener("change", e => {
  state.settings.event = e.target.value;
  renderSettings();
  renderProfiles();
  renderResults();
  save();
});
$("step").addEventListener("change", e => {
  state.settings.step = parseFloat(e.target.value);
  renderResults();
  save();
});
$("theme").addEventListener("change", e => {
  state.settings.theme = e.target.value;
  setTheme(state.settings.theme);
  save();
});
$("lang").addEventListener("change", e => {
  state.settings.lang = e.target.value;
  setLang(state.settings.lang);
  translatePage();
  renderSettings();
  renderProfiles();
  renderResults();
  warmup.render();
  referee.render();
  checklist.render();
  install.render();
  save();
  alerts.schedule();
});
$("unit").addEventListener("change", e => {
  changeUnit(e.target.value);
  renderSettings();
  renderProfiles();
  renderResults();
  warmup.render();
  save();
  alerts.schedule();
});
$("profiles").addEventListener("input", e => {
  const f = e.target.dataset.f;
  if (!f) return;
  state.profiles[+e.target.closest(".profile").dataset.i][f] = e.target.value;
  renderResults();
  save();
});
// Champ validé (clavier fermé) avec un classement affiché : moment choisi pour la demande d'avis
$("profiles").addEventListener("change", () => {
  if (!$("ranking").hidden) comparisonDone();
});
$("profiles").addEventListener("click", e => {
  if (!e.target.closest("[data-remove]")) return;
  state.profiles.splice(+e.target.closest(".profile").dataset.i, 1);
  renderProfiles();
  renderResults();
  save();
});
$("add").addEventListener("click", addProfile);

// --- Navigation : les onglets du bas (comparateur, #echauffement, #arbitrage, #checklist) se remplacent dans
// l'historique ; les paramètres (#parametres) s'ouvrent par-dessus et le bouton retour du téléphone les referme ---
let openedInApp = false;
let lastTab = "";
function route() {
  const page = PAGES[location.hash] || "home";
  Object.values(PAGES).forEach(id => $(id).hidden = id !== page);
  if (page !== "settingsPage") lastTab = location.hash in TABS ? location.hash : "";
  $("tabbar").hidden = page === "settingsPage";
  $("tabbar").querySelectorAll("a").forEach(a => a.toggleAttribute("aria-current", a.dataset.page === page));
  if (page !== "settingsPage") $("tabbar").style.setProperty("--tab-index", Object.values(TABS).indexOf(page));
  fitTabbar();
  if (page === "warmupPage") warmup.render();
  if (page === "refereePage") referee.render();
  if (page === "checklistPage") checklist.render();
  alerts.setScreenOn(page === "warmupPage");
  window.scrollTo(0, 0);
}
// Texte grossi dans les réglages du téléphone (ou langue aux libellés longs) : on réduit les libellés de la
// barre d'onglets jusqu'à ce que chacun tienne dans sa bulle ; en dessous de 60 %, ils finissent par « … »
function fitTabbar() {
  const bar = $("tabbar");
  if (bar.hidden) return;
  const spans = [...bar.querySelectorAll("span")];
  const overflows = () => spans.some(s => s.scrollWidth > s.clientWidth + 0.5);
  bar.style.removeProperty("--tab-scale");
  for (let scale = 0.95; scale >= 0.6 && overflows(); scale -= 0.05) bar.style.setProperty("--tab-scale", scale.toFixed(2));
}
window.addEventListener("resize", fitTabbar);
document.fonts?.ready.then(fitTabbar);
const goTo = hash => {
  history.replaceState(null, "", hash || location.pathname);
  route();
};
window.addEventListener("hashchange", () => {
  openedInApp = location.hash === "#parametres";
  route();
});
$("tabbar").addEventListener("click", e => {
  const a = e.target.closest("a");
  if (!a) return;
  e.preventDefault();
  goTo(new URL(a.href).hash);
});
// Swipe horizontal sur mobile : onglet suivant (vers la gauche) ou précédent (vers la droite).
// Ignoré dans les zones qui défilent horizontalement, le champ en cours d'édition (déplacement du curseur),
// les fenêtres, et hors des onglets.
let swipe = null;
document.addEventListener("touchstart", e => {
  const t = e.touches[0];
  swipe = e.touches.length === 1 && !$("tabbar").hidden && e.target !== document.activeElement && !e.target.closest(".scroll, .summary-line, dialog")
    ? { x: t.clientX, y: t.clientY } : null;
}, { passive: true });
document.addEventListener("touchend", e => {
  if (!swipe) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const hashes = Object.keys(TABS);
  const next = hashes.indexOf(lastTab) + (dx < 0 ? 1 : -1);
  if (next >= 0 && next < hashes.length) goTo(hashes[next]);
}, { passive: true });
const closeSettings = () => {
  if (openedInApp) return history.back();
  goTo(lastTab);
};
document.querySelectorAll(".back").forEach(a => a.addEventListener("click", e => {
  e.preventDefault();
  closeSettings();
}));
// Geste / bouton retour de l'appli Android : appelé par MainActivity. Renvoie true si l'appli l'a géré
// (fermeture des paramètres, comme la flèche retour), false pour laisser Android quitter l'appli.
window.onAndroidBack = () => {
  if ($("settingsPage").hidden) return false;
  closeSettings();
  return true;
};

setTheme(state.settings.theme);
setLang(state.settings.lang);
translatePage();
route();
renderSettings();
renderProfiles();
renderResults();
alerts.schedule();
const install = initInstall();
