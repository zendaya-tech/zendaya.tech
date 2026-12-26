const SIDE = 96;

/** Un logo entier dans un carré de 96 pixels, fond transparent. L'API n'accepte rien de plus gros. */
export async function shrink(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("Cette image ne se lit pas. Prenez un PNG ou un JPEG.");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const scale = Math.min(SIDE / image.width, SIDE / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  canvas.getContext("2d")!.drawImage(image, (SIDE - width) / 2, (SIDE - height) / 2, width, height);
  image.close();
  return canvas.toDataURL("image/png");
}
