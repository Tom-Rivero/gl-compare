// Demande d'avis Google Play dans l'appli Android, après une comparaison saisie à la main :
// à la 3e session où l'athlète compare, puis toutes les 10 sessions. Google décide seul d'afficher
// ou non la fenêtre (quota), sans rien nous dire. Sur le site web, Capacitor est absent et rien ne se passe.
const plugin = globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor.Plugins.InAppReview : null;
const KEY = "meetday-review";

export const shouldAsk = sessions => sessions >= 3 && (sessions - 3) % 10 === 0;

let counted = false;
export function comparisonDone() {
  if (!plugin || counted) return;
  counted = true;
  let sessions = 0;
  try { sessions = +localStorage.getItem(KEY) || 0; } catch (e) {}
  sessions++;
  try { localStorage.setItem(KEY, sessions); } catch (e) {}
  if (shouldAsk(sessions)) plugin.requestReview().catch(() => {});
}
