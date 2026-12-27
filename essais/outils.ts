import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";

export const DASHBOARD = "http://localhost:3101";
export const ADMIN = "http://localhost:3102";
export const API = "http://localhost:3103";
export const SITE = "http://localhost:3104";
export const PASSWORD = "un mot de passe d'essai";

export async function signUp(page: Page, name: string, email: string) {
  await page.goto(`${DASHBOARD}/inscription`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Votre nom").fill(name);
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Le même, encore une fois").fill(PASSWORD);
  await page.getByLabel(/conditions d’utilisation/).check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: `Bonjour ${name}` })).toBeVisible();
}

/** Adresse puis mot de passe, sur le dashboard comme sur la console. */
export async function signIn(page: Page, at: string, email: string, password = PASSWORD) {
  await page.goto(`${at}/connexion`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Suivant" }).click();
}

/** Le code à six chiffres d'une application d'authentification (RFC 6238). `shift` : le suivant, un code ne servant qu'une fois. */
export function code(secret: string, shift = 0) {
  const bits = [...secret.replace(/\s/g, "")].map((letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + shift));
  const mac = createHmac("sha1", key).update(step).digest();
  return String((mac.readUInt32BE(mac.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
