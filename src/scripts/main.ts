import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;
const header = document.querySelector<HTMLElement>(".site-header");
const themeToggle = document.querySelector<HTMLButtonElement>("#themeToggle");
const menuToggle = document.querySelector<HTMLButtonElement>("#menuToggle");
const mobilePanel = document.querySelector<HTMLElement>("#mobilePanel");
const accordionItems = document.querySelectorAll<HTMLElement>(".accordion-item");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function updateThemeControl(): void {
  if (!themeToggle) return;
  const isDark = root.dataset.theme === "dark";
  themeToggle.setAttribute(
    "aria-label",
    isDark ? "Activer le thème clair" : "Activer le thème sombre",
  );
}

function setMenuState(open: boolean): void {
  menuToggle?.classList.toggle("active", open);
  mobilePanel?.classList.toggle("open", open);
  menuToggle?.setAttribute("aria-expanded", String(open));
  menuToggle?.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  mobilePanel?.setAttribute("aria-hidden", String(!open));
}

updateThemeControl();

themeToggle?.addEventListener("click", () => {
  const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = nextTheme;
  localStorage.setItem("theme", nextTheme);
  updateThemeControl();
});

menuToggle?.addEventListener("click", () => {
  setMenuState(!mobilePanel?.classList.contains("open"));
});

document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    const selector = link.getAttribute("href");
    const target = selector ? document.querySelector<HTMLElement>(selector) : null;
    if (!target) return;

    event.preventDefault();
    setMenuState(false);

    const offset = (header?.offsetHeight ?? 0) + 24;
    window.scrollTo({
      top: target.getBoundingClientRect().top + window.scrollY - offset,
      behavior: reduceMotion.matches ? "auto" : "smooth",
    });
  });
});

function activateAccordion(item: HTMLElement): void {
  accordionItems.forEach((panel) => panel.classList.remove("active"));
  item.classList.add("active");
}

accordionItems.forEach((item) => {
  item.addEventListener("pointerenter", () => activateAccordion(item));
  item.addEventListener("focusin", () => activateAccordion(item));
});

document.querySelectorAll<HTMLElement>(".scrub-text").forEach((element) => {
  const words = element.textContent?.trim().split(/\s+/) ?? [];
  element.replaceChildren(
    ...words.flatMap((word, index) => {
      const span = document.createElement("span");
      span.className = "word";
      span.textContent = word;
      return index === words.length - 1 ? [span] : [span, document.createTextNode(" ")];
    }),
  );
});

function initMotion(): void {
  if (reduceMotion.matches) {
    gsap.set([".image-reveal", ".hero-copy > *", ".scrub-text .word"], {
      clearProps: "all",
      opacity: 1,
    });
    return;
  }

  const context = gsap.context(() => {
    gsap.from(".hero-copy > *", {
      opacity: 0,
      y: 34,
      duration: 1,
      ease: "power3.out",
      stagger: 0.12,
    });

    gsap.from(".hero-art", {
      opacity: 0,
      scale: 0.88,
      rotate: -2,
      duration: 1.25,
      ease: "power3.out",
      delay: 0.1,
    });

    gsap.utils.toArray<HTMLElement>(".image-reveal:not(.hero-art)").forEach((element) => {
      gsap.fromTo(
        element,
        { opacity: 0.62, scale: 0.9, y: 34 },
        {
          opacity: 1,
          scale: 1,
          y: 0,
          ease: "none",
          scrollTrigger: {
            trigger: element,
            start: "top 92%",
            end: "bottom 18%",
            scrub: true,
          },
        },
      );
    });

    gsap.to(".scrub-text .word", {
      opacity: 1,
      ease: "none",
      stagger: 0.08,
      scrollTrigger: {
        trigger: ".method",
        start: "top 70%",
        end: "bottom 45%",
        scrub: true,
      },
    });

    ScrollTrigger.create({
      start: 20,
      end: "max",
      onUpdate: (self) => {
        header?.classList.toggle("scrolled", self.scroll() > 20);
        const shouldHide =
          self.direction === 1 &&
          self.scroll() > 420 &&
          !mobilePanel?.classList.contains("open");
        gsap.to(header, {
          yPercent: shouldHide ? -120 : 0,
          duration: 0.35,
          ease: "power3.out",
          overwrite: true,
        });
      },
    });

    const media = gsap.matchMedia();
    media.add("(min-width: 1061px)", () => {
      ScrollTrigger.create({
        trigger: ".method",
        start: "top 110px",
        end: "bottom bottom",
        pin: ".method-pin",
        pinSpacing: false,
      });
    });
  });

  window.addEventListener("pagehide", () => context.revert(), { once: true });
}

if (document.readyState === "complete") {
  initMotion();
} else {
  window.addEventListener("load", initMotion, { once: true });
}
