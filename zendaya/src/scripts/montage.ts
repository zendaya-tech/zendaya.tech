/**
 * L'éventail de Kora se déplie avec le défilement : `--open` va de 0 (tout est
 * rangé derrière la fenêtre) à 1. Sans script ou en mouvement réduit, il reste ouvert.
 */
const fans = [...document.querySelectorAll<HTMLElement>(".km")];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function unfold(): void {
  for (const fan of fans) {
    if (calm.matches) { fan.style.removeProperty("--open"); continue; }
    const { top } = fan.getBoundingClientRect();
    // Déjà à l'écran quand la page s'ouvre : il part de là, et s'ouvre plus vite.
    const start = Math.min(innerHeight * 0.72, top + scrollY);
    const reach = start < innerHeight * 0.72 ? innerHeight * 0.4 : innerHeight * 0.6;
    const part = Math.min(1, Math.max(0, (start - top) / reach));
    fan.style.setProperty("--open", (part * part * (3 - 2 * part)).toFixed(4));
  }
}

let waiting = false;
const ask = () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; unfold(); });
};
if (fans.length > 0) {
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
  calm.addEventListener("change", ask);
  unfold();
}
