// Le ciel de « Ce qu'on sait faire » et de la fin de l'accueil : une voie lactée, des étoiles sur trois
// profondeurs qui glissent avec le défilement, quelques grandes étoiles à
// branches et, de temps en temps, une étoile filante.

import { randomizer } from "./kora-galaxy";

interface Star { x: number; y: number; depth: number; size: number; tone: number; phase: number; pace: number }
interface Meteor { x: number; y: number; angle: number; length: number; born: number }

const TONES = ["#ffffff", "#cfdcff", "#cdbaff", "#ffe3bd"];
const FRAME = 1000 / 30;
const METEOR = 1.1;

/** Une étoile floue ; `rays` lui donne ses quatre branches. */
function sprite(color: string, rays: boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const side = rays ? 160 : 32;
  const half = side / 2;
  canvas.width = canvas.height = side;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  const glow = (reach: number, core: number, alpha: number): CanvasGradient => {
    const fill = pen.createRadialGradient(half, half, 0, half, half, reach);
    fill.addColorStop(0, "#fff");
    fill.addColorStop(core, color);
    fill.addColorStop(core + 0.08, `${color}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`);
    fill.addColorStop(1, `${color}00`);
    return fill;
  };
  pen.fillStyle = rays ? glow(half * 0.6, 0.1, 0.34) : glow(half, 0.34, 0.5);
  pen.fillRect(0, 0, side, side);
  if (!rays) return canvas;
  // Chaque branche est une ellipse très plate, plus longue à la verticale.
  for (const [width, height] of [[half * 0.72, 1.5], [1.5, half]] as const) {
    pen.save();
    pen.translate(half, half);
    pen.scale(width, height);
    const ray = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
    ray.addColorStop(0, "#fff");
    ray.addColorStop(0.35, `${color}cc`);
    ray.addColorStop(1, `${color}00`);
    pen.fillStyle = ray;
    pen.fillRect(-1, -1, 2, 2);
    pen.restore();
  }
  return canvas;
}

const canvas = document.querySelector<HTMLCanvasElement>("[data-stars]");
const pen = canvas?.getContext("2d");
if (canvas && pen) {
  const scene = canvas.closest<HTMLElement>("section")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const random = randomizer(0x5354);
  const small = innerWidth < 700;
  const dots = TONES.map((tone) => sprite(tone, false));
  const flares = TONES.map((tone) => sprite(tone, true));

  /** La bande de la voie lactée monte de gauche à droite. */
  const inBand = (x: number): number => 0.86 - x * 0.72 + (random() + random() + random() - 1.5) * 0.3;
  const stars: Star[] = Array.from({ length: small ? 620 : 1700 }, (_, index) => {
    const x = random();
    const far = index % 5 < 3;
    return {
      x, y: far ? inBand(x) : random(), depth: far ? 0.12 : 0.2 + random() * 0.5,
      size: far ? 1.3 + random() * 1.7 : 2.2 + random() ** 3 * 6,
      tone: Math.floor(random() ** 1.6 * TONES.length), phase: random() * 6.28, pace: 0.6 + random() * 1.9,
    };
  });
  const bright: Star[] = Array.from({ length: small ? 14 : 36 }, (_, index) => ({
    x: (index + random()) / (small ? 14 : 36), y: random(), depth: 0.55 + random() * 0.45,
    size: 46 + random() ** 2 * 124, tone: index % TONES.length, phase: random() * 6.28, pace: 0.5 + random() * 0.7,
  }));

  let width = 0;
  let height = 0;
  let age = 0;
  let last = 0;
  let frame = 0;
  let next = 1.5;
  let meteor: Meteor | null = null;
  // Le ciel se penche un peu vers la souris.
  const aim = { x: 0, y: 0 };
  const lean = { x: 0, y: 0 };

  // Près d'un mot, une étoile pâlit : elle ne doit pas se lire comme un accent.
  const words = Array.from(scene.querySelectorAll<HTMLElement>(".studio-heading > *, .studio-rail__item, .studio-deck > *, .home-next__inner > *")).map((element) => {
    // La place des mots, et non celle du bloc, qui prend toute la largeur.
    const text = document.createRange();
    text.selectNodeContents(element);
    return { element, text };
  });
  let boxes: DOMRect[] = [];
  const clear = (x: number, y: number, room: number, least: number): number => {
    let near = 1;
    for (const { left, right, top, bottom } of boxes) {
      const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
      near = Math.min(near, away / room);
    }
    return Math.max(near, least);
  };

  const wrap = (value: number, span: number): number => ((value % span) + span) % span;

  const draw = (): void => {
    if (!width) return;
    pen.clearRect(0, 0, width, height);

    // La lueur de la voie lactée, sous les étoiles.
    for (const [x, y, reach, color] of [[0.16, 0.8, 0.42, "#6a3df055"], [0.5, 0.5, 0.5, "#7b4bff4d"], [0.84, 0.2, 0.46, "#3f63ff4a"], [0.66, 0.38, 0.22, "#ff9a6a26"]] as const) {
      const size = Math.max(width, height) * reach;
      const cloud = pen.createRadialGradient(x * width, y * height, 0, x * width, y * height, size);
      cloud.addColorStop(0, color);
      cloud.addColorStop(1, `${color.slice(0, 7)}00`);
      pen.fillStyle = cloud;
      pen.fillRect(0, 0, width, height);
    }

    const box = scene.getBoundingClientRect();
    const slide = -box.top * 0.16;
    const sky = canvas.getBoundingClientRect();
    boxes = words.filter(({ element }) => !element.matches(".is-pinned .studio-deck:not(.is-active) *")).map(({ text }) => {
      const { x, y, width: wide, height: tall } = text.getBoundingClientRect();
      return new DOMRect(x - sky.x, y - sky.y, wide, tall);
    });
    const place = (star: Star, margin: number): [number, number] => [
      wrap(star.x * width - (age * 3 + lean.x * 26) * star.depth, width + margin * 2) - margin,
      wrap(star.y * height - (slide + lean.y * 18) * star.depth, height + margin * 2) - margin,
    ];
    for (const star of stars) {
      const [x, y] = place(star, 6);
      const beat = Math.sin(age * star.pace + star.phase);
      pen.globalAlpha = (star.depth < 0.15 ? 0.62 + 0.2 * beat : 0.72 + 0.28 * beat) * clear(x, y, 14, 0.4);
      pen.drawImage(dots[star.tone]!, x - star.size / 2, y - star.size / 2, star.size, star.size);
    }
    for (const star of bright) {
      const [x, y] = place(star, 70);
      const beat = 0.5 + 0.5 * Math.sin(age * star.pace + star.phase);
      const size = star.size * (0.78 + 0.32 * beat);
      pen.globalAlpha = (0.7 + 0.3 * beat) * clear(x, y, 46, 0.05);
      pen.drawImage(flares[star.tone]!, x - size / 2, y - size / 2, size, size);
    }

    if (meteor) {
      const part = (age - meteor.born) / METEOR;
      const [cos, sin] = [Math.cos(meteor.angle), Math.sin(meteor.angle)];
      const run = part * width * 0.42;
      const [x, y] = [meteor.x + cos * run, meteor.y + sin * run];
      const tail = pen.createLinearGradient(x, y, x - cos * meteor.length, y - sin * meteor.length);
      tail.addColorStop(0, "#fff");
      tail.addColorStop(0.25, "#cdbaffb0");
      tail.addColorStop(1, "#cdbaff00");
      pen.globalAlpha = Math.sin(Math.min(part, 1) * Math.PI);
      pen.strokeStyle = tail;
      pen.lineWidth = 2.4;
      pen.lineCap = "round";
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x - cos * meteor.length, y - sin * meteor.length);
      pen.stroke();
      pen.drawImage(flares[0]!, x - 22, y - 22, 44, 44);
    }
    pen.globalAlpha = 1;
  };

  const tick = (now: number): void => {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME - 2) return;
    age += Math.min((now - last) / 1000, 0.1);
    last = now;
    lean.x += (aim.x - lean.x) * 0.06;
    lean.y += (aim.y - lean.y) * 0.06;
    if (meteor && age - meteor.born > METEOR) {
      meteor = null;
      next = age + 3 + Math.random() * 4;
    } else if (!meteor && age > next) {
      meteor = { x: width * (0.05 + Math.random() * 0.6), y: height * Math.random() * 0.35, angle: 0.32 + Math.random() * 0.3, length: 130 + Math.random() * 130, born: age };
    }
    draw();
  };

  const stop = (): void => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const play = (): void => {
    if (frame || reduced.matches) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  let seen = false;
  new IntersectionObserver(([entry]) => {
    seen = entry!.isIntersecting;
    if (seen) play();
    else stop();
  }, { rootMargin: "120px" }).observe(canvas);
  reduced.addEventListener("change", () => {
    stop();
    meteor = null;
    if (seen) play();
    draw();
  });
  scene.addEventListener("pointermove", ({ clientX, clientY }) => {
    aim.x = clientX / innerWidth - 0.5;
    aim.y = clientY / innerHeight - 0.5;
  }, { passive: true });
  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }).observe(canvas);
}
