import { expect, test } from "@playwright/test";
import { ADMIN, API, code, DASHBOARD, PASSWORD, signIn, signUp, SITE, wide } from "./outils";

// Dans cet ordre : le premier compte créé est le propriétaire de la console (ZENDAYA_ADMINS=1).
test.describe.configure({ mode: "serial" });
const phone = { width: 375, height: 812 };

test("le site : les offres, le formulaire de projet, le plan du site", async ({ page, request }) => {
  await page.goto(`${SITE}/fr/`);
  const plans = page.locator("#abonnements");
  await expect(plans.locator("article")).toHaveCount(3);
  await expect(plans).toContainText("crédits par semaine");
  await expect(plans).not.toContainText(/Forge|Ujamora/);

  let sent = "";
  await page.route("https://api.zendaya.tech/api/leads", async (route) => {
    sent = route.request().postData() ?? "";
    await route.fulfill({ json: { ok: true }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.getByLabel("Votre besoin").fill("Une boutique en ligne");
  await page.getByLabel("Votre nom").fill("Awa");
  await page.getByLabel("Téléphone ou e-mail").fill("600000000");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("C’est envoyé.")).toBeVisible();
  // Ce que le navigateur a envoyé, l'API d'ici doit l'accepter.
  const answer = await request.post(`${API}/api/leads`, { headers: { "content-type": "application/x-www-form-urlencoded" }, data: sent });
  expect(answer.status()).toBe(200);

  const map = await (await request.get(`${SITE}/sitemap.xml`)).text();
  for (const [, url] of map.matchAll(/<loc>([^<]+)/g))
    expect((await request.get(url!.replace("https://zendaya.tech", SITE))).status(), url).toBe(200);
});

test("le site tient sur un téléphone", async ({ page }) => {
  await page.setViewportSize(phone);
  for (const path of ["/fr/", "/en/", "/fr/about/", "/fr/cgu/", "/fr/kora/"]) {
    await page.goto(SITE + path);
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});

let secret = "";
test("créer un compte, activer le code à six chiffres, demander de l'aide", async ({ page }) => {
  await signUp(page, "Nadia", "nadia@exemple.com");

  await page.goto(`${DASHBOARD}/abonnements`);
  await expect(page.getByText("/ 500 crédits")).toBeVisible();
  await expect(page.getByText("IA de Kora : 6 000 crédits par semaine, 12 fois plus que sans abonnement")).toBeVisible();

  await page.goto(`${DASHBOARD}/aide`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Sujet").fill("Ma synchronisation");
  await page.getByLabel("Votre message").fill("Elle ne démarre pas.");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("Elle ne démarre pas.")).toBeVisible();

  // La console refuse un compte sans second facteur, même le propriétaire.
  await signIn(page, ADMIN, "nadia@exemple.com");
  await expect(page.getByRole("heading", { name: "Protégez d’abord votre compte" })).toBeVisible();

  await page.goto(`${DASHBOARD}/securite`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Activer", exact: true }).click();
  secret = (await page.getByText(/^[A-Z2-7 ]{32,}$/).innerText()).replace(/\s/g, "");
  await page.getByLabel("Code à six chiffres").fill(code(secret));
  await page.getByRole("button", { name: "Vérifier et activer" }).click();
  await expect(page.getByText("Gardez ces codes de secours")).toBeVisible();
});

test("la console : entrer avec le code, répondre, filtrer, exporter", async ({ page }) => {
  await signIn(page, ADMIN, "nadia@exemple.com");
  await expect(page.getByRole("heading", { name: "Validation en deux étapes" })).toBeVisible();
  await page.getByLabel(/^Code/).fill(code(secret, 1));
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("heading", { name: "Vue d’ensemble." })).toBeVisible();
  await expect(page.getByText("1 demande d’aide attend une réponse")).toBeVisible();
  await expect(page.getByText("1 projet reçu du site à rappeler")).toBeVisible();

  await page.goto(`${ADMIN}/demandes`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Lire : Ma synchronisation" }).click();
  await page.getByLabel("Votre réponse").fill("Ouvrez Kora sur le second PC.");
  await page.getByRole("button", { name: "Répondre" }).click();
  await expect(page.getByText("Répondue")).toBeVisible();

  await page.goto(`${ADMIN}/utilisateurs`);
  await page.waitForLoadState("networkidle");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter en CSV" }).click();
  expect((await file).suggestedFilename()).toBe("zendaya-comptes.csv");
  await page.getByLabel("État").selectOption("expires");
  await expect(page.getByText("Aucun compte ne correspond.")).toBeVisible();

  await page.setViewportSize(phone);
  for (const path of ["/", "/utilisateurs", "/demandes", "/paiements", "/offres", "/applications", "/ia", "/boutique", "/journal"]) {
    await page.goto(ADMIN + path);
    await expect(page.locator("h1")).not.toHaveText("Cette page ne s’ouvre pas.");
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});

test("une clé d'accès remplace le mot de passe, sur le dashboard et chez Kora", async ({ page, context }) => {
  const devtools = await context.newCDPSession(page);
  await devtools.send("WebAuthn.enable");
  await devtools.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  await signUp(page, "Karim", "karim@exemple.com");
  await page.goto(`${DASHBOARD}/securite`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByLabel("Nom de cette clé").fill("Mon PC");
  await page.getByLabel("Mot de passe", { exact: false }).last().fill(PASSWORD);
  await page.getByRole("button", { name: "Créer la clé" }).click();
  await expect(page.getByText("Mon PC")).toBeVisible();

  await context.clearCookies();
  await page.goto(`${DASHBOARD}/connexion`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Utiliser une clé d’accès" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Karim" })).toBeVisible();

  // La page de l'API, celle que Kora ouvre : elle rend la main à Kora, qui n'est pas là.
  await page.goto(`${API}/api/browser/auth/authorize?challenge=${"a".repeat(43)}&state=${"b".repeat(30)}&device=PC-ESSAI`);
  await expect(page.getByText("Kora", { exact: true })).toBeVisible();
  const back = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("/auth/authorize"));
  await page.getByRole("button", { name: "Utiliser une clé d’accès" }).click();
  expect((await back).status()).toBeLessThan(400);
});

test("un mot de passe faux ne dit pas si l'adresse existe", async ({ page }) => {
  const said: string[] = [];
  for (const email of ["nadia@exemple.com", "personne@exemple.com"]) {
    await signIn(page, DASHBOARD, email, "ce n'est pas le bon");
    said.push(await page.getByRole("alert").innerText());
  }
  expect(said[0]).toBe(said[1]);
});

test("l'anglais, le thème sombre et le téléphone sur le dashboard", async ({ page }) => {
  await page.setViewportSize(phone);
  await signIn(page, DASHBOARD, "karim@exemple.com");
  await expect(page.getByRole("heading", { name: "Bonjour Karim" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Votre compte" }).click();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Hello Karim" })).toBeVisible();
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  for (const path of ["/", "/profil", "/securite", "/applications", "/abonnements", "/aide"]) {
    await page.goto(DASHBOARD + path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});
