const SIDE = 1000;
/** Ce que l'API accepte, en caractères base64 : 500 Ko d'image. */
const HEAVY = 660_000;

/** La photo d'un article : 1000 pixels au plus, fond blanc, assez légère pour un téléphone. */
export async function readPhoto(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("Cette image ne se lit pas. Prenez un PNG, un JPEG ou un WebP.");
  const scale = Math.min(1, SIDE / image.width, SIDE / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return asPhoto(canvas);
}

/** Le dessin, en JPEG assez léger pour l'API. */
export function asPhoto(canvas: HTMLCanvasElement): string {
  for (const quality of [0.86, 0.7, 0.5]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length < HEAVY) return data;
  }
  throw new Error("Cette photo est trop lourde. Prenez-en une plus simple.");
}

/** Un fichier entier, en base64. */
export async function readBase64(file: Blob): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Ce fichier ne se lit pas."));
    reader.readAsDataURL(file);
  });
  return url.slice(url.indexOf(",") + 1);
}
