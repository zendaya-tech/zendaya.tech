import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { galaxy } from "./kora-galaxy";

gsap.registerPlugin(ScrollTrigger);

const page = document.querySelector<HTMLElement>("[data-kora]");
const all = <T extends HTMLElement>(selector: string, from: ParentNode = document): T[] =>
  Array.from(from.querySelectorAll<T>(selector));

// --- Ce qui bouge en boucle -------------------------------------------------
// Une scène ne tourne que si elle est à l'écran et que la page n'est pas en pause.

interface Loop { play(): void; stop(): void }
const loops = new Map<Element, Loop>();
const seen = new Set<Element>();
let paused = false;

const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) seen.add(target); else seen.delete(target);
    const loop = loops.get(target);
    if (isIntersecting && !paused) loop?.play(); else loop?.stop();
  }
}, { threshold: 0.12 });

function watch(element: Element, loop: Loop): void {
  loops.set(element, loop);
  watcher.observe(element);
}

function forget(element: Element): void {
  loops.get(element)?.stop();
  loops.delete(element);
  watcher.unobserve(element);
}

const motionButtons = all<HTMLButtonElement>("[data-motion]");
function pause(on: boolean): void {
  paused = on;
  for (const button of motionButtons) {
    button.classList.toggle("is-paused", on);
    const label = button.querySelector("[data-label]");
    if (label) label.textContent = (on ? button.dataset.play : button.dataset.pause) ?? "";
  }
  for (const [element, loop] of loops) if (!on && seen.has(element)) loop.play(); else loop.stop();
}
for (const button of motionButtons) button.addEventListener("click", () => pause(!paused));

// --- Outils des scènes ------------------------------------------------------

type Timeline = gsap.core.Timeline;
const FADE = 0.45;

/** Montre un seul élément d'une pile, les autres s'effacent. */
function show(line: Timeline, scene: Element, stack: string, index: number, at: string | number = "<", duration = FADE): void {
  const layers = all(`[data-stack="${stack}"] > *`, scene);
  line.to(layers, { opacity: (i: number) => (i === index ? 1 : 0), duration, ease: "power1.inOut" }, at);
}

/** Position dans la fenêtre, sans tenir compte des transformations en cours. */
function spot(target: HTMLElement, root: HTMLElement): { x: number; y: number } {
  let x = target.offsetWidth * 0.6;
  let y = target.offsetHeight * 0.55;
  let node: HTMLElement | null = target;
  while (node && node !== root) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

function hand(scene: HTMLElement, id: string) {
  const cursor = scene.querySelector<HTMLElement>(`[data-cursor="${id}"]`);
  const root = scene.querySelector<HTMLElement>("[data-window]");
  const ring = cursor?.querySelector("i") ?? null;
  return {
    cursor,
    go(line: Timeline, target: HTMLElement | null, duration = 0.9, at?: string | number): void {
      if (!cursor || !root || !target) return;
      line.to(cursor, { x: () => spot(target, root).x, y: () => spot(target, root).y, duration, ease: "power2.inOut" }, at);
    },
    click(line: Timeline): void {
      if (!cursor || !ring) return;
      line
        .to(cursor.querySelector("svg"), { scale: 0.82, duration: 0.1, yoyo: true, repeat: 1 })
        .fromTo(ring, { scale: 0.2, opacity: 0.8 }, { scale: 1, opacity: 0, duration: 0.5 }, "<");
    },
  };
}

/** Écrit un texte lettre par lettre. */
function type(line: Timeline, element: HTMLElement | null, text: string, duration: number, at?: string | number): void {
  if (!element) return;
  const state = { n: 0 };
  line.fromTo(state, { n: 0 }, {
    n: text.length, duration, ease: "none", immediateRender: false,
    onUpdate: () => { element.textContent = text.slice(0, Math.round(state.n)); },
  }, at);
}

const newLoop = (): Timeline => gsap.timeline({ paused: true, repeat: -1, repeatRefresh: true, defaults: { ease: "power2.out" } });
const asLoop = (line: Timeline): Loop => ({ play: () => void line.play(), stop: () => void line.pause() });

// --- Les scènes -------------------------------------------------------------

const scenes: Record<string, (scene: HTMLElement) => Timeline> = {
  // Une page s'ouvre depuis un nouvel onglet, puis on change d'Espace.
  hero(scene) {
    const you = hand(scene, "you");
    const dots = all("[data-dot]", scene);
    const typed = scene.querySelector<HTMLElement>("[data-typed]");
    const hint = typed?.textContent ?? "";
    const line = newLoop();
    line.set(you.cursor, { opacity: 1, x: () => (scene.offsetWidth * 0.62), y: () => scene.offsetHeight * 0.5 }, 0);
    line.to({}, { duration: 2.6 });
    you.go(line, dots[1] ?? null, 1.1);
    you.click(line);
    show(line, scene, "tint", 1);
    show(line, scene, "list", 1);
    show(line, scene, "page", 1);
    show(line, scene, "address", 1);
    line.to(dots, { opacity: (i: number) => (i === 1 ? 1 : 0.4), duration: 0.3 }, "<");
    line.to(you.cursor, { x: () => scene.offsetWidth * 0.56, y: () => scene.offsetHeight * 0.45, duration: 1.2, ease: "power2.inOut" }, "+=0.5");
    line.to({}, { duration: 1.8 });
    you.go(line, dots[0] ?? null, 1.1);
    you.click(line);
    line.call(() => { if (typed) typed.textContent = hint; });
    show(line, scene, "tint", 0);
    show(line, scene, "list", 0);
    show(line, scene, "page", 2);
    show(line, scene, "address", 2);
    line.to(dots, { opacity: (i: number) => (i === 0 ? 1 : 0.4), duration: 0.3 }, "<");
    you.go(line, scene.querySelector("[data-search]"), 1, "+=0.2");
    you.click(line);
    type(line, typed, "kribi", 0.9);
    line.to({}, { duration: 0.5 });
    show(line, scene, "page", 0);
    show(line, scene, "address", 0);
    line.to({}, { duration: 1.4 });
    return line;
  },

  assistant(scene) {
    const ai = hand(scene, "ai");
    const you = hand(scene, "you");
    const get = (selector: string) => scene.querySelector<HTMLElement>(selector);
    const steps = all("[data-step]");
    const step = (index: number) => () => steps.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    const name = get('[data-field="name"]');
    const slot = get('[data-field="slot"]');
    const nameText = name?.textContent ?? "";
    const slotText = slot?.textContent ?? "";
    const form = get(".kp--form");
    const addresses = all('[data-stack="address"] > *', scene);
    const line = newLoop();

    line.addLabel("step0", 0)
      .set([get('[data-done="0"]'), get('[data-done="1"]'), get("[data-approve]"), get("[data-sent]"), get("[data-ring]"), ai.cursor, you.cursor, get("[data-ask]"), form], { opacity: 0 }, 0)
      .set(get("[data-send]"), { opacity: 1 }, 0)
      .set([ai.cursor, you.cursor], { x: () => scene.offsetWidth * 0.55, y: () => scene.offsetHeight * 0.7 }, 0)
      .call(() => { if (name) name.textContent = ""; if (slot) slot.textContent = ""; }, [], 0.01)
      .call(step(0), [], 0.02)
      .fromTo(get("[data-ask]"), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5 }, 0.3)
      .set(addresses, { opacity: (i: number) => i }, 0)
      .to(form, { opacity: 1, duration: 0.6 }, 1.5)
      .to(addresses, { opacity: (i: number) => 1 - i, duration: 0.4 }, "<")
      .to(get("[data-ring]"), { opacity: 1, duration: 0.5 }, "<")
      .to(get('[data-done="0"]'), { opacity: 1, duration: 0.4 }, "<0.2")
      .to({}, { duration: 0.7 })
      .addLabel("step1")
      .call(step(1))
      .to(ai.cursor, { opacity: 1, duration: 0.3 }, "+=0.05");
    ai.go(line, name);
    ai.click(line);
    type(line, name, nameText, 0.8);
    ai.go(line, slot, 0.7);
    ai.click(line);
    type(line, slot, slotText, 0.9);
    line.to(get('[data-done="1"]'), { opacity: 1, duration: 0.4 });
    ai.go(line, get("[data-send]"), 0.8);
    line.addLabel("step2").call(step(2))
      .fromTo(get("[data-approve]"), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5 }, "+=0.05")
      .to(you.cursor, { opacity: 1, duration: 0.3 }, "+=0.5");
    you.go(line, get("[data-allow]"), 1.1);
    you.click(line);
    line.to(get("[data-approve]"), { opacity: 0.45, duration: 0.3 });
    ai.click(line);
    line.to(get("[data-send]"), { opacity: 0, duration: 0.3 })
      .to(get("[data-sent]"), { opacity: 1, duration: 0.4 }, "<0.1")
      .to([ai.cursor, you.cursor, get("[data-ring]")], { opacity: 0, duration: 0.5 }, "+=0.8")
      .to({}, { duration: 2.4 });

    // les trois légendes servent aussi de raccourcis dans la scène
    steps.forEach((button, index) => button.addEventListener("click", () => {
      if (paused) pause(false);
      line.play(`step${index}`, false);
    }));
    return line;
  },

  pilot(scene) {
    const mcp = hand(scene, "mcp");
    const lines = all("[data-line]", scene);
    const pulse = scene.querySelector("[data-pulse]");
    const picked = scene.querySelector("[data-picked]");
    const row = scene.querySelector<HTMLElement>('[data-train="1"]');
    const ring = scene.querySelector("[data-ring]");
    const line = newLoop();
    const send = (index: number): void => {
      line.fromTo(lines[index] ?? null, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 }, "+=0.5")
        .fromTo(pulse, { xPercent: 0, opacity: 1 }, { xPercent: 100, duration: 0.6, ease: "power1.inOut" })
        .to(pulse, { opacity: 0, duration: 0.15 });
    };
    line.set([lines, mcp.cursor, ring, picked, pulse], { opacity: 0 }, 0)
      .set(mcp.cursor, { x: () => (scene.querySelector<HTMLElement>("[data-window]")?.offsetWidth ?? 0) * 0.8, y: () => (scene.querySelector<HTMLElement>("[data-window]")?.offsetHeight ?? 0) * 0.85 }, 0);
    send(0);
    line.to(ring, { opacity: 1, duration: 0.4 });
    send(1);
    line.to(mcp.cursor, { opacity: 1, duration: 0.3 });
    send(2);
    mcp.go(line, row, 0.9);
    mcp.click(line);
    line.to(picked, { opacity: 1, duration: 0.3 }, "<0.1")
      .fromTo(lines[3] ?? null, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4 }, "+=0.4")
      .to({}, { duration: 3.4 });
    return line;
  },

  palette(scene) {
    const typed = scene.querySelector<HTMLElement>("[data-typed]");
    const line = newLoop();
    all("[data-search]", scene).forEach((block, index) => {
      show(line, scene, "rows", -1, index ? undefined : 0);
      type(line, typed, block.dataset.search ?? "", 0.7);
      show(line, scene, "rows", index);
      line.to({}, { duration: 2.6 });
    });
    return line;
  },

  little(scene) {
    const win = scene.querySelector("[data-little]");
    return newLoop()
      .fromTo(win, { opacity: 0, y: 46, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: "back.out(1.4)" })
      .to({}, { duration: 3.6 })
      .to(win, { scale: 1.12, opacity: 0, duration: 0.55, ease: "power2.in" })
      .to({}, { duration: 0.7 });
  },

  player(scene) {
    const video = scene.querySelector("[data-video]");
    const bar = scene.querySelector("[data-progress]");
    // à gauche et grande dans sa page, puis petite dans le coin
    return newLoop()
      .fromTo(bar, { scaleX: 0.08 }, { scaleX: 0.7, duration: 8, ease: "none" }, 0)
      .fromTo(video, { scale: 1.55 }, { scale: 1, duration: 0.9, ease: "power3.inOut", immediateRender: false }, 1.6)
      .fromTo(scene.querySelectorAll(".k-player__page i"), { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.08, immediateRender: false }, 1.9)
      .to(scene.querySelectorAll(".k-player__page i"), { opacity: 0, duration: 0.3 }, 6.6)
      .to(video, { scale: 1.55, duration: 0.8, ease: "power3.inOut" }, 6.7)
      .to({}, { duration: 0.6 });
  },

  capture(scene) {
    const shot = scene.querySelector("[data-shot]");
    const sheet = scene.querySelector(".k-capture__page");
    return newLoop()
      .fromTo(shot, { scale: 1.18, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7 })
      .to(sheet, { opacity: 0.25, duration: 0.12, yoyo: true, repeat: 1 }, "+=0.7")
      .to(sheet, { y: -10, duration: 0.5, ease: "power2.inOut" }, "+=0.1")
      .to({}, { duration: 1.6 })
      .to(shot, { opacity: 0, duration: 0.4 })
      .to(sheet, { y: 0, duration: 0.5 }, "<");
  },

  downloads(scene) {
    const bar = scene.querySelector("[data-bar]");
    const line = newLoop();
    show(line, scene, "dl", 2, 0, 0.08);
    line.fromTo(bar, { scaleX: 0.04, opacity: 1 }, { scaleX: 0.58, duration: 2, ease: "none" }, 0);
    show(line, scene, "dl", 1, ">", 0.08);
    line.to(bar, { opacity: 0.4, duration: 0.3 }, "<").to({}, { duration: 1.5 });
    show(line, scene, "dl", 2, ">", 0.08);
    line.to(bar, { opacity: 1, duration: 0.3 }, "<").to(bar, { scaleX: 1, duration: 1.6, ease: "none" });
    show(line, scene, "dl", 0, ">", 0.08);
    line.to({}, { duration: 2.2 });
    return line;
  },
};

// --- Ce que le visiteur commande ---------------------------------------------

(function initSpaces(): void {
  const section = document.querySelector<HTMLElement>("[data-spaces]");
  if (!section) return;
  const buttons = all("[data-space]", section);
  const stacks = [all("[data-wash]", section), ...all("[data-stack]", section).map((stack) => Array.from(stack.children)), all("[data-dot]", section)];
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
    for (const layers of stacks) layers.forEach((layer, i) => layer.classList.toggle("is-on", i === index));
  }));
})();

(function initAddons(): void {
  const section = document.querySelector<HTMLElement>("[data-addons]");
  if (!section) return;
  const buttons = all<HTMLButtonElement>("[data-addon]", section);
  let touched = false;
  const set = (index: number, on: boolean): void => {
    buttons[index]?.setAttribute("aria-pressed", String(on));
    section.classList.toggle(`has-addon-${index}`, on);
    if (index !== 2) return;
    for (const stack of all('[data-stack="page"], [data-stack="address"]', section)) {
      Array.from(stack.children).forEach((layer, i) => layer.classList.toggle("is-on", i === Number(on)));
    }
  };
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    touched = true;
    set(index, button.getAttribute("aria-pressed") !== "true");
  }));

  // à l'arrivée, les trois lignes s'exécutent une fois, l'une après l'autre
  const once = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return;
    once.disconnect();
    buttons.forEach((_, index) => window.setTimeout(() => { if (!touched) set(index, true); }, 500 + index * 1100));
  }, { threshold: 0.6 });
  const scene = section.querySelector(".k-addons__window");
  if (scene) once.observe(scene);
})();

// --- Mouvement ----------------------------------------------------------------

const media = gsap.matchMedia();

media.add("(prefers-reduced-motion: no-preference)", () => {
  page?.classList.add("is-moving");
  const running: Element[] = [];

  for (const canvas of all<HTMLCanvasElement>("[data-galaxy]")) {
    const sky = galaxy(canvas);
    watch(canvas, { play: () => sky.play(), stop: () => sky.stop() });
    running.push(canvas);
  }
  for (const scene of all("[data-scene]")) {
    const build = scenes[scene.dataset.scene ?? ""];
    if (!build) continue;
    watch(scene, asLoop(build(scene)));
    running.push(scene);
  }

  gsap.fromTo("[data-hero-tilt]", { rotationX: 13, scale: 0.95 }, {
    rotationX: 0, scale: 1, ease: "none",
    scrollTrigger: { trigger: "[data-hero-tilt]", start: "top 72%", end: "top 16%", scrub: 0.6 },
  });
  gsap.to("[data-hero] .k-galaxy", {
    yPercent: 12, ease: "none",
    scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
  });
  gsap.fromTo("[data-words] span", { opacity: 0.16 }, {
    opacity: 1, ease: "none", stagger: 0.12,
    scrollTrigger: { trigger: "[data-words]", start: "top 80%", end: "bottom 52%", scrub: 0.4 },
  });
  for (const item of all("[data-rise]")) {
    gsap.from(item, { opacity: 0, y: 44, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: item, start: "top 88%", once: true } });
  }
  gsap.from("[data-gather] li", {
    x: (index: number) => (index % 2 ? 1 : -1) * (40 + index * 22), rotation: (index: number) => (index % 2 ? 4 : -4), opacity: 0.15,
    ease: "power2.out", scrollTrigger: { trigger: "[data-gather]", start: "top 92%", end: "top 48%", scrub: 0.6 },
  });
  gsap.from("[data-usage] i", {
    scaleX: 0, duration: 1.1, ease: "power3.out", stagger: 0.09,
    scrollTrigger: { trigger: "[data-usage]", start: "top 84%", once: true },
  });
  void document.fonts.ready.then(() => ScrollTrigger.refresh());

  return () => {
    page?.classList.remove("is-moving");
    running.forEach(forget);
  };
});

media.add("(prefers-reduced-motion: reduce)", () => {
  for (const canvas of all<HTMLCanvasElement>("[data-galaxy]")) galaxy(canvas).still();
});
