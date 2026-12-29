// Section Services : la scène reste épinglée pendant que le scroll fait
// défiler les onglets. Le pin est en CSS (position: sticky) ; ce script ne
// fait que désigner l'onglet actif à partir de la position de scroll.

const section = document.querySelector<HTMLElement>("[data-services]");
const scroller = section?.querySelector<HTMLElement>(".studio-services__scroll");
const decks = section ? Array.from(section.querySelectorAll<HTMLElement>("[data-deck]")) : [];
const rails = section ? Array.from(section.querySelectorAll<HTMLButtonElement>("[data-rail]")) : [];

if (section && scroller && decks.length > 0) {
  const wide = window.matchMedia("(min-width: 901px)");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active = -1;

  const setActive = (index: number): void => {
    if (index === active) return;
    active = index;
    decks.forEach((deck, i) => deck.classList.toggle("is-active", i === index));
    rails.forEach((rail, i) => {
      rail.classList.toggle("is-active", i === index);
      rail.setAttribute("aria-pressed", String(i === index));
    });
  };

  const update = (): void => {
    if (!section.classList.contains("is-pinned")) return;
    const rect = scroller.getBoundingClientRect();
    const travel = rect.height - window.innerHeight;
    if (travel <= 0) {
      setActive(0);
      return;
    }
    const p = Math.min(1, Math.max(0, -rect.top / travel));
    setActive(Math.min(decks.length - 1, Math.floor(p * decks.length)));
  };

  /**
   * Sous 901px il n'y a plus de place pour une colonne d'onglets, et une scène
   * épinglée sur mobile se retourne vite contre l'utilisateur : on retombe
   * alors sur la liste empilée, où tout est visible d'un coup.
   */
  const apply = (): void => {
    const pinned = wide.matches && !reduced.matches;
    section.classList.toggle("is-pinned", pinned);
    if (pinned) {
      active = -1;
      update();
      return;
    }
    active = -1;
    for (const deck of decks) deck.classList.remove("is-active");
    for (const rail of rails) rail.classList.remove("is-active");
  };

  // Un onglet choisi : on défile jusqu'au milieu de sa part de la course.
  rails.forEach((rail, i) => rail.addEventListener("click", () => {
    const rect = scroller.getBoundingClientRect();
    const travel = rect.height - window.innerHeight;
    window.scrollTo({ top: window.scrollY + rect.top + (travel * (i + 0.5)) / decks.length, behavior: "smooth" });
  }));

  apply();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", apply);
  wide.addEventListener("change", apply);
  reduced.addEventListener("change", apply);
}
