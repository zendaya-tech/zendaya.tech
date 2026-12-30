import { asPhoto } from "./photo";

/**
 * L'image d'un article quand personne n'en a choisi : la première image d'une
 * vidéo, un assemblage des images d'un ZIP, sinon une affiche avec son nom.
 * Tout se passe dans le navigateur de l'équipe : le fichier n'est qu'ouvert, jamais lancé.
 */
const [WIDE, HIGH] = [1200, 900];
/** Une image plus lourde, une fois décompressée, est laissée de côté. */
const HEAVY = 40_000_000;
const PICTURE = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;
const MOVIE = /\.(mp4|mov|webm|mkv|m4v)$/i;
/** Des formats qui sont des ZIP sous un autre nom. */
const PACKED = /\.(zip|apk|epub|docx|xlsx|pptx)$/i;

function sheet(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [WIDE, HIGH];
  return [canvas, canvas.getContext("2d")!];
}
type Box = [x: number, y: number, width: number, height: number];

/** Remplit la case sans déformer, en coupant ce qui dépasse. */
function fill(pen: CanvasRenderingContext2D, source: CanvasImageSource, width: number, height: number, [x, y, w, h]: Box) {
  const scale = Math.max(w / width, h / height);
  const [cut, tall] = [w / scale, h / scale];
  pen.drawImage(source, (width - cut) / 2, (height - tall) / 2, cut, tall, x, y, w, h);
}
function violet(pen: CanvasRenderingContext2D) {
  const paint = pen.createLinearGradient(0, 0, WIDE, HIGH);
  paint.addColorStop(0, "#5b32ce");
  paint.addColorStop(1, "#1b1036");
  pen.fillStyle = paint;
  pen.fillRect(0, 0, WIDE, HIGH);
}

// --- Une vidéo ---

const once = (video: HTMLVideoElement, event: string) => new Promise<void>((resolve, reject) => {
  const late = setTimeout(() => reject(new Error("late")), 15_000);
  video.addEventListener(event, () => { clearTimeout(late); resolve(); }, { once: true });
  video.addEventListener("error", () => { clearTimeout(late); reject(new Error("unreadable")); }, { once: true });
});
/** Une image toute noire, ou presque : le fondu d'ouverture. */
function dark(pen: CanvasRenderingContext2D) {
  const { data } = pen.getImageData(0, 0, WIDE, HIGH);
  let light = 0;
  for (let at = 0; at < data.length; at += 4 * 997) light += data[at]! + data[at + 1]! + data[at + 2]!;
  return light / (data.length / (4 * 997)) < 40;
}

async function fromMovie(file: Blob): Promise<string | null> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  try {
    [video.muted, video.playsInline, video.preload] = [true, true, "auto"];
    const loaded = once(video, "loadeddata");
    video.src = url;
    await loaded;
    if (!video.videoWidth) return null;
    const [canvas, pen] = sheet();
    // La première image ; si elle est noire, la suivante qui montre quelque chose.
    for (const at of [0, 1, 3, 8, video.duration / 3]) {
      if (at > 0) {
        if (!(at < video.duration)) continue;
        const moved = once(video, "seeked");
        video.currentTime = at;
        await moved;
      }
      fill(pen, video, video.videoWidth, video.videoHeight, [0, 0, WIDE, HIGH]);
      if (!dark(pen)) break;
    }
    return asPhoto(canvas);
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

// --- Un ZIP : sa table, puis seulement les images choisies ---

type Entry = { name: string; packed: boolean; size: number; real: number; at: number };
const view = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());

async function entries(file: Blob): Promise<Entry[]> {
  const from = Math.max(0, file.size - 65_557);
  const tail = await view(file, from, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return [];
  const [size, start] = [tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)];
  if (size > 30_000_000 || start + size > file.size) return [];
  const table = await view(file, start, start + size);
  const found: Entry[] = [];
  for (let at = 0; at + 46 <= table.byteLength && table.getUint32(at, true) === 0x02014b50;) {
    const [name, extra, comment] = [table.getUint16(at + 28, true), table.getUint16(at + 30, true), table.getUint16(at + 32, true)];
    const method = table.getUint16(at + 10, true);
    const locked = (table.getUint16(at + 8, true) & 1) === 1;
    if (!locked && (method === 0 || method === 8) && at + 46 + name <= table.byteLength) {
      found.push({
        name: new TextDecoder().decode(new Uint8Array(table.buffer, at + 46, name)), packed: method === 8,
        size: table.getUint32(at + 20, true), real: table.getUint32(at + 24, true), at: table.getUint32(at + 42, true),
      });
    }
    at += 46 + name + extra + comment;
  }
  return found;
}

async function open(file: Blob, entry: Entry, most: number): Promise<Blob | null> {
  const head = await view(file, entry.at, entry.at + 30);
  if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) return null;
  const from = entry.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const body = file.slice(from, from + entry.size);
  if (!entry.packed) return entry.size <= most ? body : null;
  // La taille annoncée peut mentir : on compte ce qui sort, et on s'arrête.
  const reader = body.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts);
    total += value.length;
    if (total > most) {
      void reader.cancel();
      return null;
    }
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
}

const LAYOUTS: Record<number, (gap: number) => Box[]> = {
  1: () => [[0, 0, WIDE, HIGH]],
  2: (gap) => [0, 1].map((n) => [n * (WIDE + gap) / 2, 0, (WIDE - gap) / 2, HIGH]),
  3: (gap) => [[0, 0, (WIDE - gap) * 0.6, HIGH], ...[0, 1].map((n): Box => [(WIDE - gap) * 0.6 + gap, n * (HIGH + gap) / 2, (WIDE - gap) * 0.4, (HIGH - gap) / 2])],
  4: (gap) => [0, 1, 2, 3].map((n) => [(n % 2) * (WIDE + gap) / 2, Math.floor(n / 2) * (HIGH + gap) / 2, (WIDE - gap) / 2, (HIGH - gap) / 2]),
};

async function fromPack(file: File): Promise<string | null> {
  const all = (await entries(file)).filter(({ name }) => !/(^|\/)(__MACOSX|\.)/.test(name));
  const pictures = all.filter(({ name, real }) => PICTURE.test(name) && real > 1_500 && real <= HEAVY);
  // Une application : son icône. Un livre : sa couverture. Sinon les plus grandes images, pas les petits pictogrammes.
  const icon = /\.apk$/i.test(file.name) ? /ic_launcher|app_?icon/i : /\.epub$/i.test(file.name) ? /cover|couv/i : null;
  const large = (list: Entry[]) => [...list].sort((a, b) => b.real - a.real);
  const named = icon ? large(pictures.filter(({ name }) => icon.test(name))).slice(0, 1) : [];
  const wanted = named.length > 0 ? named : large(pictures).slice(0, 12);
  const images: ImageBitmap[] = [];
  for (const entry of wanted) {
    if (images.length === 4) break;
    const blob = await open(file, entry, HEAVY).catch(() => null);
    const image = blob && await createImageBitmap(blob).catch(() => null);
    if (image) images.push(image);
  }
  if (images.length === 0) {
    const movie = all.find(({ name, real }) => MOVIE.test(name) && real <= 200_000_000);
    const blob = movie && await open(file, movie, 200_000_000).catch(() => null);
    return blob ? fromMovie(blob) : null;
  }
  const [canvas, pen] = sheet();
  const [first] = images as [ImageBitmap, ...ImageBitmap[]];
  if (images.length === 1 && Math.max(first.width, first.height) <= 640) {
    // Une icône agrandie deviendrait floue : elle se pose au milieu.
    violet(pen);
    const scale = 420 / Math.max(first.width, first.height);
    pen.drawImage(first, (WIDE - first.width * scale) / 2, (HIGH - first.height * scale) / 2, first.width * scale, first.height * scale);
  } else {
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, WIDE, HIGH);
    LAYOUTS[images.length]!(12).forEach((box, at) => fill(pen, images[at]!, images[at]!.width, images[at]!.height, box));
  }
  for (const image of images) image.close();
  return asPhoto(canvas);
}

/** L'image trouvée dans le fichier à vendre, ou rien. Une image vendue seule est sa propre photo. */
export async function coverOf(file: File): Promise<string | null> {
  if (MOVIE.test(file.name)) return fromMovie(file);
  if (PACKED.test(file.name)) return fromPack(file).catch(() => null);
  return null;
}

/** Une affiche simple : le nom de l'article, et ce que c'est. */
export function poster(name: string, kind: string): string {
  const [canvas, pen] = sheet();
  violet(pen);
  pen.strokeStyle = "#ffffff1c";
  pen.lineWidth = 90;
  for (const radius of [260, 470, 680]) { pen.beginPath(); pen.arc(WIDE, 0, radius, 0, Math.PI * 2); pen.stroke(); }
  pen.fillStyle = "#fff";
  pen.textBaseline = "alphabetic";
  const font = (size: number, weight: number) => { pen.font = `${weight} ${size}px Outfit, "Segoe UI", system-ui, sans-serif`; };
  let size = 128;
  let rows: string[] = [];
  // Le plus gros possible, sur quatre lignes au plus.
  for (; size >= 52; size -= 8) {
    font(size, 640);
    rows = [];
    for (const word of name.split(/\s+/)) {
      const last = rows.at(-1);
      if (last && pen.measureText(`${last} ${word}`).width <= WIDE - 180) rows[rows.length - 1] = `${last} ${word}`;
      else rows.push(word);
    }
    if (rows.length <= 4 && rows.every((row) => pen.measureText(row).width <= WIDE - 180)) break;
  }
  rows.slice(0, 4).forEach((row, at, { length }) => pen.fillText(row, 90, HIGH - 170 - (length - 1 - at) * size * 1.08, WIDE - 180));
  font(40, 500);
  pen.fillStyle = "#d8caff";
  pen.fillText(kind, 90, HIGH - 90, WIDE - 180);
  return asPhoto(canvas);
}
