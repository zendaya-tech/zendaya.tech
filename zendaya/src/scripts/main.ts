import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;

// La toile du hero est une vidéo : le reset CSS de prefers-reduced-motion
// n'atteint que les animations et transitions, il faut la mettre en pause.
// À l'arrêt elle tient sa première image, celle sur laquelle la boucle est construite.
(function syncHeroVideo(): void {
  const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const video = document.querySelector<HTMLVideoElement>(".hero video");
  if (!media || !video) return;

  // Un play() lance avant que la video ne soit prete est rejete, et l'attribut
  // autoplay ne reprend pas toujours la main : on ne relance que quand elle
  // peut effectivement jouer, sinon elle reste bloquee sur son poster.
  const resume = (): void => {
    if (media.matches || !video.paused) return;
    void video.play().catch(() => {});
  };

  const sync = (): void => {
    if (media.matches) {
      video.pause();
      return;
    }
    resume();
  };

  if (media.matches) video.pause();

  video.addEventListener("canplay", resume);
  video.addEventListener("loadeddata", resume);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) resume();
  });
  media.addEventListener("change", sync);

  if (video.readyState >= 3) resume();
})();

// La séquence d'entrée est purement CSS ; on la retire une fois le dernier
// tween terminé, pour qu'un changement de breakpoint ne puisse pas la rejouer.
(function retireEntrance(): void {
  const last = document.querySelector<HTMLElement>(".cue-track");
  const cue = last?.closest<HTMLElement>("a");

  // Pages sans hero (les pages projet) : rien a attendre, mais on laisse la
  // sequence du header aller au bout plutot que de la couper en plein vol.
  if (!cue) {
    window.setTimeout(() => root.classList.add("is-entered"), 1200);
    return;
  }

  const done = (): void => {
    window.clearTimeout(safety);
    cue.removeEventListener("animationend", done);
    root.classList.add("is-entered");
  };

  const safety = window.setTimeout(done, 4000);
  cue.addEventListener("animationend", done);
})();

// Le raccourci de contact n'apparait qu'une fois le hero passe, puis s'efface
// devant le bloc contact qui porte deja ses propres actions.
(function initContactFab(): void {
  const fab = document.querySelector<HTMLElement>("[data-contact-fab]");
  if (!fab) return;

  const hero = document.querySelector<HTMLElement>(".hero");
  const contact = document.querySelector<HTMLElement>("#contact");
  let heroVisible = Boolean(hero);
  let contactVisible = false;

  const apply = (): void => {
    fab.classList.toggle("is-visible", !heroVisible && !contactVisible);
  };

  const heroObserver = hero
    ? new IntersectionObserver(
        ([entry]) => {
          heroVisible = entry?.isIntersecting ?? false;
          apply();
        },
        { threshold: 0.28 },
      )
    : null;

  const contactObserver = contact
    ? new IntersectionObserver(
        ([entry]) => {
          contactVisible = entry?.isIntersecting ?? false;
          apply();
        },
        { threshold: 0.05 },
      )
    : null;

  if (hero) heroObserver?.observe(hero);
  if (contact) contactObserver?.observe(contact);
  apply();

  window.addEventListener(
    "pagehide",
    () => {
      heroObserver?.disconnect();
      contactObserver?.disconnect();
    },
    { once: true },
  );
})();

// Une seule scene epinglee orchestre le manifeste puis le jeu de cartes.
// Chaque carte arrive et vient s'aligner avec celles deja posees : la grille
// finale est la mise en page normale, l'animation ne fait que retarder
// l'apparition de chacune.
(function initScrollStory(): void {
  const story = document.querySelector<HTMLElement>("[data-scroll-story]");
  const stage = story?.querySelector<HTMLElement>("[data-scroll-stage]");
  const intro = story?.querySelector<HTMLElement>("[data-scroll-intro]");
  const question = story?.querySelector<HTMLElement>(".scroll-story__question");
  const manifesto = story?.querySelector<HTMLElement>(".scroll-story__manifesto");
  const deckTitle = story?.querySelector<HTMLElement>("[data-scroll-deck-title]");
  const cards = story
    ? gsap.utils.toArray<HTMLElement>(story.querySelectorAll("[data-scroll-card]"))
    : [];

  if (!story || !stage || !intro || !question || !manifesto || !deckTitle || cards.length === 0) {
    return;
  }

  ScrollTrigger.config({ ignoreMobileResize: true });

  const media = gsap.matchMedia();

  media.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.set(question, { opacity: 0.38, y: 32 });
    gsap.set(manifesto, { opacity: 0, y: 70, scale: 1.04 });
    gsap.set(deckTitle, { opacity: 0, y: 40 });
    gsap.set(cards, { opacity: 0, y: 54, scale: 0.94 });
    story.classList.add("is-motion-ready");

    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: story,
        start: "top top",
        end: () => `+=${window.innerHeight * (cards.length + 3)}`,
        pin: stage,
        pinSpacing: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    timeline
      .to(question, { opacity: 1, y: 0, duration: 0.65, ease: "power2.out" })
      .to(manifesto, { opacity: 1, y: 0, scale: 1, duration: 1, ease: "power3.out" }, "<0.12")
      .to({}, { duration: 0.55 })
      .to(intro, { opacity: 0, yPercent: -8, scale: 0.72, duration: 1, ease: "power2.in" })
      .to(deckTitle, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, "<0.35");

    cards.forEach((card, index) => {
      timeline
        .to(card, { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: "power3.out" })
        .to({}, { duration: index === cards.length - 1 ? 1.2 : 0.4 });
    });

    void document.fonts.ready.then(() => ScrollTrigger.refresh());

    return () => {
      story.classList.remove("is-motion-ready");
    };
  });

  window.addEventListener("pagehide", () => media.revert(), { once: true });
})();

// Les trois projets partagent une scene epinglee mais pas le meme langage de
// mouvement: construction pour Forge, ouverture laterale pour Domilix,
// empilement physique pour Ujamora.
(function initProjectsShowcase(): void {
  const showcase = document.querySelector<HTMLElement>("[data-projects-showcase]");
  const stage = showcase?.querySelector<HTMLElement>("[data-projects-stage]");
  const intro = showcase?.querySelector<HTMLElement>("[data-projects-intro]");
  const scenes = showcase
    ? gsap.utils.toArray<HTMLElement>(showcase.querySelectorAll("[data-project-scene]"))
    : [];

  if (!showcase || !stage || !intro || scenes.length !== 3) return;

  const forge = scenes[0];
  const domilix = scenes[1];
  const ujamora = scenes[2];

  if (!forge || !domilix || !ujamora) return;

  const forgeMedia = forge.querySelector<HTMLElement>("[data-project-media]");
  const forgeCopy = forge.querySelector<HTMLElement>("[data-project-copy]");
  const domilixMedia = domilix.querySelector<HTMLElement>("[data-project-media]");
  const domilixCopy = domilix.querySelector<HTMLElement>("[data-project-copy]");
  const ujamoraMedia = ujamora.querySelector<HTMLElement>("[data-project-media]");
  const ujamoraCopy = ujamora.querySelector<HTMLElement>("[data-project-copy]");

  if (!forgeMedia || !forgeCopy || !domilixMedia || !domilixCopy || !ujamoraMedia || !ujamoraCopy) {
    return;
  }

  const media = gsap.matchMedia();

  media.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.set(intro, { opacity: 0, y: 64 });
    gsap.set(scenes, { opacity: 0 });

    gsap.set(forgeMedia, { scale: 0.78, rotation: -5, yPercent: 12 });
    gsap.set(forgeCopy, { opacity: 0, xPercent: -18 });

    gsap.set(domilixMedia, { scale: 1.16, xPercent: -30 });
    gsap.set(domilixCopy, { opacity: 0, xPercent: 22 });

    gsap.set(ujamoraMedia, { scale: 0.8, rotation: 11, yPercent: 28 });
    gsap.set(ujamoraCopy, { opacity: 0, yPercent: -18 });

    showcase.classList.add("is-motion-ready");

    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: showcase,
        start: "top top",
        end: () => `+=${window.innerHeight * 6.2}`,
        pin: stage,
        pinSpacing: true,
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    timeline
      .to(intro, { opacity: 1, y: 0, duration: 0.85, ease: "power3.out" })
      .to({}, { duration: 0.55 })
      .to(intro, { opacity: 0, yPercent: -12, scale: 0.9, duration: 0.85, ease: "power2.in" })

      .to(forge, { opacity: 1, duration: 0.18 })
      .to(forgeMedia, { scale: 1, rotation: 0, yPercent: 0, duration: 1.15, ease: "power3.out" }, "<")
      .to(forgeCopy, { opacity: 1, xPercent: 0, duration: 0.9, ease: "power3.out" }, "<0.14")
      .to({}, { duration: 0.7 })
      .to(forge, { opacity: 0, xPercent: -10, scale: 0.9, duration: 0.9, ease: "power2.in" })

      .to(domilix, { opacity: 1, duration: 0.18 })
      .to(domilixMedia, { scale: 1, xPercent: 0, duration: 1.15, ease: "power3.out" }, "<")
      .to(domilixCopy, { opacity: 1, xPercent: 0, duration: 0.95, ease: "power3.out" }, "<0.12")
      .to({}, { duration: 0.7 })
      .to(domilixCopy, { opacity: 0, xPercent: -14, duration: 0.65, ease: "power2.in" })
      .to(domilixMedia, { scale: 1.08, duration: 0.8, ease: "power2.in" }, "<")
      .to(domilix, { opacity: 0, duration: 0.45 }, "<0.28")

      .to(ujamora, { opacity: 1, duration: 0.18 })
      .to(ujamoraMedia, { scale: 1, rotation: -1.5, yPercent: 0, duration: 1.2, ease: "power3.out" }, "<")
      .to(ujamoraCopy, { opacity: 1, yPercent: 0, duration: 0.95, ease: "power3.out" }, "<0.14")
      .to({}, { duration: 1.15 });

    void document.fonts.ready.then(() => ScrollTrigger.refresh());

    return () => {
      showcase.classList.remove("is-motion-ready");
    };
  });

  window.addEventListener("pagehide", () => media.revert(), { once: true });
})();
