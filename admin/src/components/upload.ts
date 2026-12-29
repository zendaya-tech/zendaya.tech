import { beginFile, sendPart } from "../server/store";
import { readBase64 } from "./photo";

const PART = 1_000_000;
const pause = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

/** Envoie un fichier morceau par morceau, et rend son numéro. Une coupure courte se rattrape seule. */
export async function sendFile(file: File, tell: (part: number) => void): Promise<string> {
  tell(0);
  const { id } = await beginFile({ data: { name: file.name, size: file.size } });
  for (let at = 0; at < file.size;) {
    const data = await readBase64(file.slice(at, at + PART));
    for (let tries = 1; ; tries += 1) {
      try {
        at = (await sendPart({ data: { id, at, data } })).received;
        break;
      } catch (error) {
        if (tries === 5) throw error;
        await pause(tries * 2_000);
      }
    }
    tell(at / file.size);
  }
  return id;
}

export const sizeOf = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1_000))} Ko` : `${Math.round(bytes / 1_000_000).toLocaleString("fr-FR")} Mo`);
