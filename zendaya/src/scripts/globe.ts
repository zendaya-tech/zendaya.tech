import globeData from "../data/globe.json";

// Globe filaire en projection orthographique, dessiné au canvas 2D.
// Pas de dépendance 3D : on ne trace que des lignes, une projection suffit.
// Contours : Natural Earth 110m, domaine public, simplifiés à la construction.

// tuples explicites : sans eux, noUncheckedIndexedAccess rend lon/lat optionnels
type Ring = [number, number][];

const WORLD = globeData.world as Ring[];
const CAMEROON = globeData.cameroon as Ring[];

// centre du Cameroun, calculé depuis ses propres contours
const CAM_LON = 12.25;
const CAM_LAT = 7.29;

const DEG = Math.PI / 180;

const canvas = document.querySelector<HTMLCanvasElement>("[data-globe]");
const hero = document.querySelector<HTMLElement>(".studio-hero");
const ctx = canvas?.getContext("2d") ?? null;

if (canvas && ctx) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let centerX = 0;
  let baseCenterY = 0;
  let baseRadius = 0;
  let strength = 1; // attenuation sur petit ecran, ou le globe passe sous le texte

  // Les couleurs viennent du CSS pour suivre la bascule de theme sans
  // etre dupliquees ici. Relues a chaque changement, pas a chaque image.
  const palette = { edge: "", grid: "", line: "", fill: "", mark: "", label: "" };
  const readPalette = (): void => {
    const style = getComputedStyle(document.querySelector(".studio") ?? document.body);
    palette.edge = style.getPropertyValue("--globe-edge").trim() || "rgba(168,139,255,.4)";
    palette.grid = style.getPropertyValue("--globe-grid").trim() || "rgba(168,139,255,.18)";
    palette.line = style.getPropertyValue("--globe-line").trim() || "rgba(226,220,245,.42)";
    palette.fill = style.getPropertyValue("--globe-fill").trim() || "rgba(168,139,255,.22)";
    palette.mark = style.getPropertyValue("--globe-mark").trim() || "#bda6ff";
    palette.label = style.getPropertyValue("--globe-label").trim() || "#f6f4fb";
  };
  let spin = -20; // longitude au centre, avance toute seule
  let last = 0;
  let frame = 0;

  const measure = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sur grand écran le globe vit dans la moitié droite, que le titre
    // n'occupe pas. En dessous il n'y a plus de colonne libre : on le descend
    // sous la copie, près des boutons, et on l'atténue pour ne pas gêner la lecture.
    const wide = width >= 900;
    centerX = wide ? width * 0.7 : width * 0.82;
    baseRadius = wide ? Math.min(width * 0.23, height * 0.42) : Math.min(width * 0.46, height * 0.28);
    baseCenterY = wide ? height * 0.52 : Math.min(height * 0.78, (hero?.offsetHeight ?? height) - baseRadius * 0.55);
    strength = wide ? 1 : 0.45;
  };

  /**
   * Progression du scroll, de 0 à 1. La section suivante recouvre la terre : le
   * zoom sur le Cameroun se joue donc pendant que le hero sort de l'écran.
   */
  const progress = (): number => {
    const span = Math.max((hero?.offsetHeight ?? height) * 1.1, 420);
    return Math.min(1, Math.max(0, window.scrollY / span));
  };

  const easeInOut = (t: number): number =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /** Interpolation d'angles par le plus court chemin, sinon le globe fait un tour à l'envers. */
  const lerpAngle = (from: number, to: number, t: number): number => {
    let delta = ((to - from + 540) % 360) - 180;
    return from + delta * t;
  };

  /**
   * Projection orthographique. Renvoie null pour un point situé sur la face
   * cachée : c'est ce test qui donne l'effet de sphère sans calcul 3D.
   */
  let centerY = 0;

  const project = (
    lon: number,
    lat: number,
    lon0: number,
    lat0: number,
    radius: number,
  ): [number, number] | null => {
    const l = (lon - lon0) * DEG;
    const p = lat * DEG;
    const p0 = lat0 * DEG;
    const cosC = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
    if (cosC < 0) return null;
    return [
      centerX + radius * Math.cos(p) * Math.sin(l),
      centerY - radius * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l)),
    ];
  };

  const strokeRings = (
    rings: Ring[],
    lon0: number,
    lat0: number,
    radius: number,
    close: boolean,
  ): void => {
    for (const ring of rings) {
      ctx.beginPath();
      let drawing = false;
      for (const [lon, lat] of ring) {
        const point = project(lon, lat, lon0, lat0, radius);
        if (!point) {
          drawing = false; // le trait s'interrompt quand il passe derrière
          continue;
        }
        if (drawing) ctx.lineTo(point[0], point[1]);
        else {
          ctx.moveTo(point[0], point[1]);
          drawing = true;
        }
      }
      if (close) ctx.closePath();
      ctx.stroke();
    }
  };

  /** Méridiens et parallèles : la trame qui donne le côté « mesh ». */
  const strokeGraticule = (lon0: number, lat0: number, radius: number): void => {
    for (let lon = -180; lon < 180; lon += 20) {
      ctx.beginPath();
      let drawing = false;
      for (let lat = -90; lat <= 90; lat += 3) {
        const point = project(lon, lat, lon0, lat0, radius);
        if (!point) {
          drawing = false;
          continue;
        }
        if (drawing) ctx.lineTo(point[0], point[1]);
        else {
          ctx.moveTo(point[0], point[1]);
          drawing = true;
        }
      }
      ctx.stroke();
    }

    for (let lat = -80; lat <= 80; lat += 20) {
      ctx.beginPath();
      let drawing = false;
      for (let lon = -180; lon <= 180; lon += 3) {
        const point = project(lon, lat, lon0, lat0, radius);
        if (!point) {
          drawing = false;
          continue;
        }
        if (drawing) ctx.lineTo(point[0], point[1]);
        else {
          ctx.moveTo(point[0], point[1]);
          drawing = true;
        }
      }
      ctx.stroke();
    }
  };

  const draw = (): boolean => {
    const raw = progress();
    // le zoom et la rotation sont bouclés sur la première moitié de la course :
    // au-delà, la tuile de la section suivante passe devant le globe
    const p = easeInOut(Math.min(1, raw / 0.5));
    const radius = baseRadius * (1 + 1.5 * p);
    const lon0 = lerpAngle(spin, CAM_LON, p);
    const lat0 = CAM_LAT * p;

    // parallaxe : le globe remonte moins vite que la page, ce qui le garde
    // dans la bande encore visible pendant que la terre grossit
    centerY = baseCenterY - window.scrollY * 0.5;

    // il s'efface sur la fin de la course
    const fade = 1 - Math.max(0, (raw - 0.55) / 0.3);

    ctx.clearRect(0, 0, width, height);
    if (fade <= 0) return false;
    ctx.globalAlpha = fade * strength;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // disque de la sphère
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    strokeGraticule(lon0, lat0, radius);

    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1.1;
    strokeRings(WORLD, lon0, lat0, radius, true);

    // le Cameroun se révèle quand le zoom est engagé
    const spot = Math.min(1, Math.max(0, (raw - 0.16) / 0.18));
    if (spot > 0) {
      ctx.globalAlpha = fade * spot * strength;
      ctx.fillStyle = palette.fill;
      ctx.strokeStyle = palette.mark;
      ctx.lineWidth = 2;
      for (const ring of CAMEROON) {
        ctx.beginPath();
        let drawing = false;
        for (const [lon, lat] of ring) {
          const point = project(lon, lat, lon0, lat0, radius);
          if (!point) {
            drawing = false;
            continue;
          }
          if (drawing) ctx.lineTo(point[0], point[1]);
          else {
            ctx.moveTo(point[0], point[1]);
            drawing = true;
          }
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      const label = project(CAM_LON, CAM_LAT, lon0, lat0, radius);
      if (label) {
        ctx.beginPath();
        ctx.arc(label[0], label[1], 3.5, 0, Math.PI * 2);
        ctx.fillStyle = palette.mark;
        ctx.fill();
        ctx.font = "600 13px 'Outfit Variable', system-ui, sans-serif";
        ctx.fillStyle = palette.label;
        ctx.fillText(document.documentElement.lang === "en" ? "Cameroon" : "Cameroun", label[0] + 12, label[1] + 4);
      }
    }

    ctx.globalAlpha = 1;
    return true;
  };

  const setVisible = (visible: boolean): void => {
    canvas.style.visibility = visible ? "" : "hidden";
  };

  const tick = (now: number): void => {
    const delta = last ? Math.min(now - last, 80) : 16;
    last = now;
    spin = (spin + delta * 0.0055) % 360; // ~ un tour en 65 s

    if (!draw()) {
      // plus rien a montrer : on rend la main au navigateur et on libere
      // la couche de composition jusqu'au prochain retour vers le haut
      setVisible(false);
      stop();
      return;
    }

    setVisible(true);
    frame = window.requestAnimationFrame(tick);
  };

  const stop = (): void => {
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
  };

  const start = (): void => {
    stop();
    if (reduced.matches) {
      draw(); // image fixe, pas de rotation
      return;
    }
    last = 0;
    frame = window.requestAnimationFrame(tick);
  };

  readPalette();
  measure();
  start();

  window.addEventListener("themechange", () => {
    readPalette();
    if (reduced.matches) draw();
  });

  window.addEventListener("resize", () => {
    measure();
    if (reduced.matches) draw();
  });
  window.addEventListener(
    "scroll",
    () => {
      if (reduced.matches) {
        setVisible(draw());
        return;
      }
      // la boucle s'est arretee hors champ : on la relance en remontant
      if (!frame) start();
    },
    { passive: true },
  );
  reduced.addEventListener("change", start);
  window.addEventListener("pagehide", stop, { once: true });
}
