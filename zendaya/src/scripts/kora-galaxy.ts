// La galaxie qui accueille à la première ouverture de Kora, avec la même
// géométrie (deux bras en spirale logarithmique, disque vu de biais). La nuit,
// elle brille ; en thème clair, c'est la plaque d'un astronome : étoiles
// sombres sur fond clair.

interface Star { radius: number; angle: number; height: number; size: number; tone: number; phase: number }
interface Speck { x: number; y: number; size: number; phase: number }

const INTRO = 2.6;
const SPIN = 1 / 110;
const FRAME = 1000 / 30;
const TONES = 8;

/** Toujours le même ciel, d'une visite à l'autre. */
export function randomizer(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

/** Une pastille floue par teinte ; la dernière est la chaude du cœur. */
function sprites(light: boolean): HTMLCanvasElement[] {
  return Array.from({ length: TONES + 1 }, (_, index) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 24;
    const pen = sprite.getContext("2d");
    if (!pen) return sprite;
    const hue = 212 + (index / TONES) * 62;
    const color = index === TONES
      ? light ? "20 88% 58%" : "38 92% 82%"
      : light ? `${hue + 16} 62% 40%` : `${hue} 88% 82%`;
    const fill = pen.createRadialGradient(12, 12, 0, 12, 12, 12);
    fill.addColorStop(0, `hsl(${color})`);
    fill.addColorStop(0.45, `hsl(${color})`);
    fill.addColorStop(1, `hsl(${color} / 0)`);
    pen.fillStyle = fill;
    pen.fillRect(0, 0, 24, 24);
    return sprite;
  });
}

export interface Galaxy { play(): void; stop(): void; still(): void }

export function galaxy(canvas: HTMLCanvasElement): Galaxy {
  const pen = canvas.getContext("2d");
  const centerX = Number(canvas.dataset.x ?? 0.5);
  const centerY = Number(canvas.dataset.y ?? 0.5);
  const random = randomizer(0x5a454e44);
  const small = canvas.clientWidth < 700;

  const stars: Star[] = Array.from({ length: small ? 1500 : 3000 }, () => {
    const radius = random() ** 1.35;
    const arm = Math.floor(random() * 2) * Math.PI;
    const spread = (random() + random() + random() - 1.5) * (0.75 - 0.35 * radius);
    const warm = Math.max(0, 1 - radius * 2.2);
    return {
      radius: Math.max(radius, 0.004),
      angle: arm + Math.log(1 + radius * 9) * 2.6 + spread,
      height: (random() - 0.5) * 0.09 * (1 - radius),
      size: 1.3 + random() ** 4 * 3.4,
      tone: random() < warm ? TONES : Math.floor(random() * TONES),
      phase: random() * Math.PI * 2,
    };
  });
  const specks: Speck[] = Array.from({ length: small ? 90 : 240 }, () => ({
    x: random(), y: random(), size: 0.9 + random() ** 3 * 1.8, phase: random() * Math.PI * 2,
  }));

  let light = false;
  let set: HTMLCanvasElement[] = [];
  let width = 0;
  let height = 0;
  let age = 0;
  let last = 0;
  let frame = 0;

  const theme = (): void => {
    light = document.documentElement.dataset.theme === "light";
    set = sprites(light);
  };

  const draw = (): void => {
    if (!pen || !width) return;
    const grown = 1 - (1 - Math.min(age / INTRO, 1)) ** 3;
    const appear = Math.min(age / 0.8, 1);
    const scale = Math.max(width * 0.5, height * 0.56);
    const x0 = width * centerX;
    const y0 = height * centerY;
    const turn = age * SPIN * Math.PI * 2 - (1 - grown) * 5;
    const sin = Math.sin(-0.32);
    const cos = Math.cos(-0.32);

    pen.clearRect(0, 0, width, height);
    const flash = 1 + 1.2 * (1 - grown);
    const glows = light
      ? [[0.95, "258 90% 72%", 0.24], [0.5, "24 96% 70%", 0.3], [0.2, "24 96% 62%", 0.42]] as const
      : [[0.95, "252 80% 62%", 0.3], [0.5, "18 85% 62%", 0.3], [0.22, "40 95% 80%", 0.6]] as const;
    for (const [size, color, alpha] of glows) {
      const reach = scale * size * flash * 0.9;
      const glow = pen.createRadialGradient(x0, y0, 0, x0, y0, reach);
      glow.addColorStop(0, `hsl(${color} / ${alpha * appear})`);
      glow.addColorStop(0.4, `hsl(${color} / ${alpha * appear * 0.4})`);
      glow.addColorStop(1, `hsl(${color} / 0)`);
      pen.fillStyle = glow;
      pen.fillRect(0, 0, width, height);
    }

    const field = set[2];
    if (field) for (const speck of specks) {
      pen.globalAlpha = (0.4 + 0.25 * Math.sin(age * 0.8 + speck.phase)) * appear;
      pen.drawImage(field, speck.x * width, speck.y * height, speck.size * 1.6, speck.size * 1.6);
    }
    for (const star of stars) {
      const angle = star.angle + turn;
      const radius = star.radius * (0.03 + 0.97 * grown);
      const x = radius * Math.cos(angle);
      const y = radius * Math.sin(angle) * 0.45 + star.height * grown;
      const px = x0 + (x * cos - y * sin) * scale;
      const py = y0 + (x * sin + y * cos) * scale;
      const sprite = set[star.tone];
      if (!sprite || px < -5 || py < -5 || px > width + 5 || py > height + 5) continue;
      pen.globalAlpha = (0.78 + 0.22 * Math.sin(age * 1.3 + star.phase)) * appear;
      const size = star.size * 1.5;
      pen.drawImage(sprite, px - size / 2, py - size / 2, size, size);
    }
    pen.globalAlpha = 1;
  };

  const tick = (now: number): void => {
    frame = requestAnimationFrame(tick);
    // une fois née, elle tourne si lentement que 30 images par seconde suffisent
    if (age > INTRO && now - last < FRAME - 2) return;
    age += Math.min((now - last) / 1000, 0.1);
    last = now;
    draw();
  };

  const resize = (): void => {
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen?.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  };

  theme();
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("themechange", () => { theme(); draw(); });

  return {
    play() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    /** L'état final, sans mouvement. */
    still() {
      this.stop();
      age = Math.max(age, INTRO);
      draw();
    },
  };
}
