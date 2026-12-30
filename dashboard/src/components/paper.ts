const SIDE = 1800;
const HEAVY = 3_000_000;

const readUrl = (file: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error("Ce fichier ne se lit pas."));
  reader.readAsDataURL(file);
});

/** Une pièce d'identité : une photo réduite, encore lisible, ou un PDF tel quel. */
export async function readPaper(file: File): Promise<string> {
  if (file.type === "application/pdf") {
    if (file.size > HEAVY) throw new Error("Ce PDF est trop lourd : 3 Mo au plus. Une photo du document marche aussi.");
    return readUrl(file);
  }
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("Ce fichier ne se lit pas. Prenez une photo ou un PDF.");
  const scale = Math.min(1, SIDE / image.width, SIDE / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
