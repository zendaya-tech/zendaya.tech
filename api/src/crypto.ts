/** Mots de passe, jetons et chiffrement des données au repos. */

import {
  createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual,
} from "node:crypto";

const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((done, fail) =>
    scrypt(password.normalize("NFKC"), salt, 32, COST, (error, key) => (error ? fail(error) : done(key))),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

export async function checkPassword(password: string, kept: string | null): Promise<boolean> {
  // Sans compte, le même travail : la durée ne dit pas si l'adresse existe.
  const [salt, hash] = (kept ?? `${"0".repeat(32)}:${"0".repeat(64)}`).split(":");
  const found = await derive(password, Buffer.from(salt!, "hex"));
  return timingSafeEqual(found, Buffer.from(hash!, "hex")) && kept !== null;
}

export const token = () => randomBytes(32).toString("hex");
/** Un jeton volé dans la base ne sert à rien : on n'en garde que l'empreinte. */
export const print = (text: string) => createHash("sha256").update(text).digest("hex");
export const challengeOf = (verifier: string) =>
  createHash("sha256").update(verifier).digest("base64url");

export function seal(key: Buffer, text: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function open(key: Buffer, sealed: Uint8Array): string {
  const all = Buffer.from(sealed);
  const decipher = createDecipheriv("aes-256-gcm", key, all.subarray(0, 12));
  decipher.setAuthTag(all.subarray(12, 28));
  return Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]).toString("utf8");
}
