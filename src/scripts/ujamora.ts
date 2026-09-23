import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const media = gsap.matchMedia();

media.add("(prefers-reduced-motion: no-preference)", () => {
  const heroDevice = document.querySelector<HTMLElement>("[data-hero-device]");
  const heroItems = gsap.utils.toArray<HTMLElement>(
    ".uj-hero-copy > .uj-kicker, .uj-hero-copy > h1, .uj-hero-copy > .uj-lede, .uj-hero-copy > .uj-actions",
  );

  const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
  intro
    .from(heroItems, { opacity: 0, y: 34, duration: 0.8, stagger: 0.08 })
    .from(heroDevice, { opacity: 0, y: 100, rotation: -2.5, duration: 1.2 }, "<0.18");

  const revealItems = gsap.utils.toArray<HTMLElement>("[data-reveal]");
  revealItems.forEach((item) => {
    gsap.from(item, {
      opacity: 0,
      y: 52,
      duration: 0.9,
      ease: "power3.out",
      scrollTrigger: {
        trigger: item,
        start: "top 84%",
        once: true,
      },
    });
  });

  return () => {
    intro.kill();
  };
});

media.add("(prefers-reduced-motion: no-preference)", () => {
  const features = gsap.utils.toArray<HTMLElement>("[data-uj-feature]");

  features.forEach((feature, index) => {
    const visual = feature.querySelector<HTMLElement>("[data-feature-visual]");
    const copy = feature.querySelector<HTMLElement>(".uj-feature-copy");

    gsap.from(feature, {
      opacity: 0,
      y: 70,
      duration: 1,
      ease: "power3.out",
      scrollTrigger: {
        trigger: feature,
        start: "top 86%",
        once: true,
      },
    });

    if (visual) {
      gsap.fromTo(
        visual,
        { y: index % 2 === 0 ? 44 : -26, rotation: index % 2 === 0 ? -1.6 : 1.6 },
        {
          y: index % 2 === 0 ? -28 : 34,
          rotation: 0,
          ease: "none",
          scrollTrigger: {
            trigger: feature,
            start: "top bottom",
            end: "bottom top",
            scrub: 1,
          },
        },
      );
    }

    if (copy) {
      gsap.from(copy, {
        opacity: 0,
        x: index % 2 === 0 ? 46 : -46,
        duration: 0.9,
        ease: "power3.out",
        scrollTrigger: {
          trigger: feature,
          start: "top 72%",
          once: true,
        },
      });
    }
  });
});

window.addEventListener("pagehide", () => media.revert(), { once: true });
