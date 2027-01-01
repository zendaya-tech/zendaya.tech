import { readFile } from "node:fs/promises";
import { type Cookie, expect, type Locator, type Page, test } from "@playwright/test";
import { ADMIN, API, code, DASHBOARD, PASSWORD, signIn, signUp, SITE, wide, zip } from "./outils";

// Dans cet ordre : le premier compte créé est le propriétaire de la console (ZENDAYA_ADMINS=1).
test.describe.configure({ mode: "serial" });
const phone = { width: 375, height: 812 };
/** Une liste déroulante de la console ou du compte : on l'ouvre, on choisit. */
async function pick(page: Page, list: Locator, option: string) {
  await list.click();
  await page.getByRole("option", { name: option }).click();
}

test("les prix : l'Afrique et l'international", async ({ browser }) => {
  for (const [timezoneId, price, other] of [["Africa/Douala", "2 500 FCFA / mois", "3,99 € / mois"], ["Africa/Nairobi", "3,99 € / mois", "2 500 FCFA / mois"], ["Europe/Paris", "5,99 € / mois", "3 930 FCFA / mois"], ["America/New_York", "5,99 € / mois", "3 930 FCFA / mois"]]) {
    const page = await (await browser.newContext({ locale: "fr-FR", timezoneId })).newPage();
    // Les prix écrits dans la page, sans l'API.
    await page.route("https://api.zendaya.tech/**", (route) => route.abort());
    await page.goto(`${SITE}/fr/abonnements/`);
    const shown = page.locator("[data-plan=serval] .card__price span:visible");
    await expect(shown, timezoneId).toHaveCount(1);
    await expect(shown, timezoneId).toHaveText(new RegExp(price!.replaceAll(" ", "\\s")));
    // Le bouton change la monnaie, jamais le tarif.
    await page.getByRole("button", { name: price!.includes("€") ? "FCFA" : "Euros" }).click();
    await expect(shown, timezoneId).toHaveText(new RegExp(other!.replaceAll(" ", "\\s")));
    await page.context().close();
  }
});

test("le site : les offres, le formulaire de projet, le plan du site", async ({ page, request }) => {
  await page.goto(`${SITE}/fr/`);
  await expect(page.locator("main")).not.toContainText(/Cacao BIM|Whooitem/);
  // Les anciens liens vers une partie de l'accueil mènent à sa nouvelle page.
  await page.goto(`${SITE}/fr/projets/`);
  await page.goto(`${SITE}/fr/#jeux`);
  await expect(page).toHaveURL(`${SITE}/fr/projets/#jeux`);
  await page.goto(`${SITE}/fr/abonnements/`);
  const plans = page.locator(".studio-plans");
  await expect(plans.locator("article")).toHaveCount(3);
  await expect(plans).toContainText("3 fois plus d’usage chaque semaine");
  await expect(plans).not.toContainText(/Forge|Ujamora/);
  // Le prix suit la provenance ; la personne peut changer de monnaie.
  await plans.getByRole("button", { name: "Euros" }).click();
  await expect(plans.getByText("3,99 € / mois")).toBeVisible();
  await plans.getByRole("button", { name: "FCFA" }).click();
  await expect(plans.getByText("3,99 € / mois")).toBeHidden();
  // « Choisir » ouvre la fenêtre : la durée, le total, puis le compte.
  await plans.getByRole("link", { name: "Choisir Caracal" }).click();
  const order = page.getByRole("dialog", { name: "Zendaya Caracal" });
  await expect(order.locator("[data-order-total]")).toHaveText(/^5\s000\sFCFA$/);
  await order.getByLabel(/^12 mois/).check();
  await expect(order.locator("[data-order-total]")).toHaveText(/^50\s000\sFCFA$/);
  await expect(order.getByRole("link", { name: "Continuer vers le paiement" })).toHaveAttribute("href", /\/acheter#offre=caracal&mois=12$/);
  await order.getByRole("button", { name: "Fermer" }).click();
  await expect(order).toBeHidden();

  let sent = "";
  await page.route("https://api.zendaya.tech/api/leads", async (route) => {
    sent = route.request().postData() ?? "";
    await route.fulfill({ json: { ok: true }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto(`${SITE}/fr/services/`);
  await page.getByLabel("Votre besoin").selectOption("Une boutique en ligne");
  await page.getByLabel("Votre projet en quelques mots").fill("mes tissus");
  await page.getByLabel("Votre nom").fill("Awa");
  await page.getByLabel("Téléphone ou e-mail").fill("600000000");
  await page.getByLabel("Pour quand ?").selectOption("Dès que possible");
  await page.locator("#contact").getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("C’est envoyé, Awa.")).toBeVisible();
  expect(new URLSearchParams(sent).get("need")).toBe("Une boutique en ligne pour mes tissus");
  // Ce que le navigateur a envoyé, l'API d'ici doit l'accepter.
  expect(new URLSearchParams(sent).get("deadline")).toBe("Dès que possible");
  const answer = await request.post(`${API}/api/leads`, { headers: { "content-type": "application/x-www-form-urlencoded" }, data: sent });
  expect(answer.status()).toBe(200);

  const map = await (await request.get(`${SITE}/sitemap.xml`)).text();
  for (const [, url] of map.matchAll(/<loc>([^<]+)/g))
    expect((await request.get(url!.replace("https://zendaya.tech", SITE))).status(), url).toBe(200);
});

test("le site tient sur un téléphone", async ({ page }) => {
  await page.setViewportSize(phone);
  for (const path of ["/fr/", "/en/", "/fr/projets/", "/fr/services/", "/fr/services/app-development/", "/fr/logos/", "/fr/abonnements/", "/fr/boutique/", "/fr/panier/", "/fr/about/", "/fr/cgu/", "/fr/kora/", "/fr/perdue/", "/en/lost/", "/erreurs/503.html"]) {
    await page.goto(SITE + path);
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});

let secret = "";
let rescue = "";
/** Le dernier code donné : l'API refuse qu'il resserve. */
let given = "";
/** La session de la console : un code à six chiffres ne sert qu'une fois. */
let desk: Cookie[] = [];
test("créer un compte, activer le code à six chiffres, demander de l'aide", async ({ page }) => {
  await signUp(page, "Nadia", "nadia@exemple.com");

  await page.goto(`${DASHBOARD}/abonnements`);
  await expect(page.getByText("Vous avez utilisé 0 %")).toBeVisible();
  await expect(page.getByText("IA de Kora : 12 fois plus d’usage chaque semaine que sans abonnement")).toBeVisible();
  await expect(page.getByText("Votre e-mail n’a pas été vérifié.")).toBeVisible();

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
  rescue = await page.getByText(/^[0-9a-f]{5}-[0-9a-f]{5}$/).first().innerText();
});

test("la console : entrer avec le code, répondre, filtrer, exporter", async ({ page }) => {
  await signIn(page, ADMIN, "nadia@exemple.com");
  await expect(page.getByRole("heading", { name: "Validation en deux étapes" })).toBeVisible();
  given = code(secret, 1);
  await page.getByLabel(/^Code/).fill(given);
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
  await pick(page, page.getByLabel("État"), "Échéance dépassée");
  await expect(page.getByText("Aucun compte ne correspond.")).toBeVisible();

  // Les clés d'un service, puis le moyen de paiement qu'il encaisse.
  await page.goto(`${ADMIN}/reglages`);
  await page.waitForLoadState("networkidle");
  const campay = page.locator("form", { has: page.getByRole("heading", { name: "CamPay" }) });
  await campay.getByLabel(/Jeton/).fill("un-jeton-invente-pour-les-essais");
  await campay.getByRole("button", { name: "Enregistrer" }).click();
  await expect(campay.getByPlaceholder("Se termine par sais")).toBeVisible();
  await pick(page, page.getByLabel("Orange Money"), "CamPay");
  await page.getByRole("button", { name: "Enregistrer" }).first().click();
  await expect(campay.getByText("Encaisse Orange Money")).toBeVisible();

  await page.goto(`${ADMIN}/messages`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Titre").fill("Bienvenue à tous");
  await page.getByLabel("Message", { exact: false }).last().fill("Votre compte a une cloche.");
  page.once("dialog", (question) => question.accept());
  await page.getByRole("button", { name: "Envoyer à tous" }).click();
  await expect(page.getByText("lu par 0")).toBeVisible();

  await page.setViewportSize(phone);
  for (const path of ["/", "/statistiques", "/statistiques?jours=90", "/utilisateurs", "/abonnements", "/demandes", "/paiements", "/offres", "/articles", "/revendeurs", "/equipe", "/actualites", "/applications", "/ia", "/boutique", "/messages", "/reglages", "/journal"]) {
    await page.goto(ADMIN + path);
    await expect(page.locator("h1")).not.toHaveText("Cette page ne s’ouvre pas.");
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
  desk = await page.context().cookies();
});

/** Le site construit parle à l'API en ligne : ici, c'est celle des essais qui répond. */
const localApi = (page: Page) => page.route("https://api.zendaya.tech/**", async (route) => {
  const answer = await route.fetch({ url: route.request().url().replace("https://api.zendaya.tech", API) });
  await route.fulfill({ response: answer });
});

test("la boutique : un article ajouté, commandé sur le site, puis confirmé ; la bande et une nouvelle offre", async ({ page, browser }) => {
  await page.context().addCookies(desk);
  await page.goto(`${ADMIN}/articles`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Ajouter un article" }).click();
  await page.locator("input[type=file]").setInputFiles("zendaya/public/assets/images/logo.png");
  await page.getByLabel("Nom", { exact: true }).fill("T-shirt Zendaya");
  await page.getByLabel("Prix, en FCFA").fill("7000");
  await page.getByLabel(/^En stock/).fill("3");
  await page.getByLabel(/^Tailles/).fill("M\nL");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText("7 000 FCFA · 3 en stock · M, L")).toBeVisible();

  await page.goto(`${ADMIN}/actualites`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Ajouter une actualité" }).click();
  await page.getByLabel("Texte", { exact: false }).first().fill("La boutique est ouverte.");
  await page.getByRole("radio", { name: "Rouge" }).check();
  await pick(page, page.getByLabel("Au bout de l’annonce"), "Un bouton");
  await page.getByLabel(/^Page/).fill("/boutique/");
  await page.getByLabel("Texte du bouton").fill("Voir la boutique");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByRole("heading", { name: /La boutique est ouverte/ })).toBeVisible();
  await page.getByRole("button", { name: "Ajouter une actualité" }).click();
  await page.getByLabel("Texte", { exact: false }).first().fill("Une question ?");
  await page.getByRole("radio", { name: "Vert" }).check();
  await pick(page, page.getByLabel("Au bout de l’annonce"), "Un lien discret");
  await pick(page, page.getByLabel("Il mène à"), "L’assistant du site");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByRole("heading", { name: /Une question/ })).toBeVisible();

  await page.goto(`${ADMIN}/offres`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Créer une offre" }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Zendaya Léopard");
  await page.getByLabel(/^Prix par mois en Afrique/).fill("7000");
  await page.getByLabel(/^Crédits/).fill("4000");
  await page.getByLabel(/^Identifiant/).fill("leopard");
  await page.getByLabel(/^Sigle/).fill("LE");
  await page.getByLabel(/^Avantages, un/).fill("Un avantage à lui");
  await page.getByRole("button", { name: "Créer l’offre" }).click();
  await expect(page.getByRole("heading", { name: "Zendaya Léopard" })).toBeVisible();

  const visitor = await (await browser.newContext({ locale: "fr-FR", timezoneId: "Africa/Douala" })).newPage();
  await localApi(visitor);
  await visitor.goto(`${SITE}/fr/abonnements/`);
  await expect(visitor.locator("[data-plan=leopard]")).toContainText("Un avantage à lui");
  const band = visitor.getByRole("region", { name: "Actualités" });
  await expect(band).toHaveCSS("background-color", "rgb(27, 122, 61)");
  await band.getByRole("link", { name: "En savoir plus" }).click();
  await expect(visitor.getByRole("dialog", { name: "Assistant Zendaya" })).toBeVisible();
  await visitor.getByRole("button", { name: "Fermer la discussion" }).click();
  await band.getByRole("button", { name: "Actualité suivante" }).click();
  await expect(band).toHaveCSS("background-color", "rgb(198, 40, 40)");
  await band.getByRole("link", { name: "Voir la boutique" }).click();
  await expect(visitor).toHaveURL(`${SITE}/fr/boutique/`);
  await visitor.getByLabel("Choix").selectOption("L");
  await visitor.getByRole("button", { name: "Ajouter au panier" }).click();
  await visitor.getByRole("link", { name: "Panier, 1 article" }).click();
  await visitor.getByLabel(/^Quantité/).fill("2");
  await visitor.getByLabel(/^Quantité/).press("Tab");
  await expect(visitor.locator("[data-total]")).toHaveText(/14\s000\sFCFA/);
  await visitor.getByLabel("Votre nom").fill("Lina");
  await visitor.getByLabel("Téléphone ou e-mail").fill("600000000");
  await visitor.getByLabel(/^Pays/).fill("Cameroun, Douala, Akwa");
  await visitor.getByRole("button", { name: "Envoyer la commande" }).click();
  await expect(visitor.getByText("Votre commande n° 1 est bien reçue")).toBeVisible();

  await page.goto(`${ADMIN}/articles`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("2 × T-shirt Zendaya, L · 14 000 FCFA")).toBeVisible();
  page.once("dialog", (question) => question.accept());
  await page.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByText("7 000 FCFA · 1 en stock · M, L")).toBeVisible();
});

test("un PDF : mis en vente, acheté avec un compte neuf, puis téléchargé dans Mes achats", async ({ page, browser }) => {
  const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(1_200_000, "a")]);
  await page.context().addCookies(desk);
  await page.goto(`${ADMIN}/articles`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Ajouter un article" }).click();
  await page.getByText("Un fichier à télécharger").click();
  await page.getByLabel(/^Fichier à vendre/).setInputFiles({ name: "guide.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.locator("input[accept^='image/png']").setInputFiles("zendaya/public/assets/images/logo.png");
  await page.getByLabel("Nom", { exact: true }).fill("Guide de vente");
  await page.getByLabel("Prix, en FCFA").fill("3000");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText("3 000 FCFA · PDF, 1 Mo")).toBeVisible();

  const visitor = await (await browser.newContext({ locale: "fr-FR", timezoneId: "Africa/Douala", acceptDownloads: true })).newPage();
  await localApi(visitor);
  await visitor.goto(`${SITE}/fr/boutique/`);
  const card = visitor.locator("article", { hasText: "Guide de vente" });
  await expect(card).toContainText("PDF · 1 Mo");
  await card.getByRole("button", { name: "Ajouter au panier" }).click();
  // Un seul suffit. Avec un T-shirt, il y a une livraison : rien ne se paie en ligne.
  await card.locator("[data-add]").click();
  await expect(card.locator("[data-add]")).toHaveText("Déjà dans le panier");
  const shirt = visitor.locator("article", { hasText: "T-shirt Zendaya" });
  await shirt.getByLabel("Choix").selectOption("M");
  await shirt.getByRole("button", { name: "Ajouter au panier" }).click();
  await visitor.goto(`${SITE}/fr/panier/`);
  const go = visitor.getByRole("link", { name: "Continuer avec mon compte" });
  await expect(go).toBeVisible();
  await expect(visitor.getByLabel("Votre nom")).toBeHidden();
  const href = (await go.getAttribute("href"))!.replace("https://dashboard.zendaya.tech", DASHBOARD);

  // Sans session : on crée un compte, et la commande est toujours là.
  await visitor.goto(href);
  await expect(visitor).toHaveURL(/\/connexion/);
  await visitor.goto(`${DASHBOARD}/inscription`);
  await visitor.waitForLoadState("networkidle");
  await visitor.getByLabel("Votre nom").fill("Sofia");
  await visitor.getByRole("button", { name: "Suivant" }).click();
  await visitor.getByLabel("Adresse e-mail").fill("sofia@exemple.com");
  await visitor.getByRole("button", { name: "Suivant" }).click();
  await visitor.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await visitor.getByLabel("Le même, encore une fois").fill(PASSWORD);
  await visitor.getByLabel(/conditions d’utilisation/).check();
  await visitor.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(visitor).toHaveURL(`${DASHBOARD}/commande`);
  await expect(visitor.getByText("Guide de vente")).toBeVisible();
  await visitor.getByLabel(/^Pays/).fill("Cameroun, Douala, Akwa");
  await visitor.getByRole("button", { name: "Envoyer la commande" }).click();
  await expect(visitor.getByText("Merci, votre commande est reçue.")).toBeVisible();
  await visitor.getByRole("link", { name: "Voir mes achats" }).click();
  await expect(visitor.getByText("Commande reçue")).toBeVisible();
  await expect(visitor.getByRole("link", { name: /^Télécharger/ })).toHaveCount(0);

  await page.reload();
  await page.waitForLoadState("networkidle");
  page.once("dialog", (question) => question.accept());
  await page.locator("article", { hasText: "Guide de vente" }).getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByText("Confirmée").first()).toBeVisible();

  await visitor.goto(`${DASHBOARD}/profil`);
  await visitor.getByRole("link", { name: "Voir mes achats" }).click();
  const [file] = await Promise.all([visitor.waitForEvent("download"), visitor.getByRole("link", { name: "Télécharger Guide de vente" }).click()]);
  expect(file.suggestedFilename()).toBe("guide.pdf");
  expect((await readFile(await file.path())).equals(pdf)).toBe(true);
  await visitor.setViewportSize({ width: 360, height: 780 });
  expect(await wide(visitor)).toBeLessThanOrEqual(0);
});

test("un article sans photo : à venir, puis en vente, puis stock fini", async ({ page, browser }) => {
  await page.context().addCookies(desk);
  await page.goto(`${ADMIN}/articles`);
  await page.waitForLoadState("networkidle");
  // Un ZIP de deux images : Zendaya en fait la photo.
  const picture = (await page.evaluate(() => ["#c0392b", "#2471a3"].map((color) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [900, 700];
    const pen = canvas.getContext("2d")!;
    for (let at = 0; at < 60; at++) { pen.fillStyle = at % 2 ? color : "#fdfefe"; pen.fillRect(at * 15, 0, 15, 700 - at * 5); }
    return canvas.toDataURL("image/png").split(",")[1]!;
  }))).map((data) => Buffer.from(data, "base64"));
  await page.getByRole("button", { name: "Ajouter un article" }).click();
  await page.getByText("Un fichier à télécharger").click();
  await page.getByLabel(/^Fichier à vendre/).setInputFiles({ name: "pack.zip", mimeType: "application/zip", buffer: zip([["a.png", picture[0]!], ["b.png", picture[1]!]]) });
  await expect(page.getByText("Image prise dans votre fichier.")).toBeVisible();
  await page.getByLabel("Nom", { exact: true }).fill("Pack de rayures");
  await page.getByLabel("Prix, en FCFA").fill("2000");
  await page.getByRole("button", { name: "Mettre en vente" }).click();
  await expect(page.getByText("2 000 FCFA · ZIP")).toBeVisible();

  // Annoncé sans prix ni photo : une affiche avec son nom.
  await page.getByRole("button", { name: "Ajouter un article" }).click();
  await page.getByText("À venir", { exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Casquette Zendaya");
  await page.getByRole("button", { name: "Annoncer l’article" }).click();
  await expect(page.getByText("Prix à fixer")).toBeVisible();

  const visitor = await (await browser.newContext({ locale: "fr-FR", timezoneId: "Africa/Douala" })).newPage();
  await localApi(visitor);
  const cap = visitor.locator("article", { hasText: "Casquette Zendaya" });
  await visitor.goto(`${SITE}/fr/boutique/`);
  await expect(cap).toContainText("Prix annoncé bientôt");
  await expect(cap.getByRole("button", { name: "Bientôt disponible" })).toBeDisabled();
  for (const image of [cap.locator("img"), visitor.locator("article", { hasText: "Pack de rayures" }).locator("img")]) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth)).toBe(1200);
  }

  await page.getByRole("button", { name: "Modifier Casquette Zendaya" }).click();
  await page.getByText("Stock fini", { exact: true }).click();
  await page.getByLabel("Prix, en FCFA").fill("4000");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator("article", { hasText: "Casquette Zendaya" })).toContainText("Stock fini");
  await visitor.reload();
  await expect(cap.getByRole("button", { name: "Épuisé" })).toBeDisabled();
});

test("devenir revendeur, partager son lien, et un prix gardé dans le panier", async ({ page, browser }) => {
  // Sofia a déjà acheté : elle envoie ses pièces.
  await signIn(page, DASHBOARD, "sofia@exemple.com");
  await expect(page.getByRole("heading", { name: "Bonjour Sofia" })).toBeVisible();
  await page.goto(`${DASHBOARD}/revendeur`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Ville").fill("Douala");
  await page.getByLabel(/^Mobile Money/).fill("672005934");
  const paper = "zendaya/public/assets/images/logo.png";
  await page.getByLabel("Pièce d’identité, recto").setInputFiles(paper);
  await page.getByLabel("Acte de naissance").setInputFiles({ name: "acte.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 acte") });
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByText("Votre demande est chez nous.")).toBeVisible();

  const office = await (await browser.newContext({ locale: "fr-FR" })).newPage();
  await office.context().addCookies(desk);
  await office.goto(`${ADMIN}/revendeurs`);
  await office.waitForLoadState("networkidle");
  await office.getByRole("button", { name: "Pièce d’identité, recto" }).click();
  await expect(office.getByRole("dialog").getByRole("img")).toBeVisible();
  await office.getByRole("button", { name: "Fermer" }).click();
  office.once("dialog", (question) => question.accept());
  await office.getByRole("button", { name: "Accepter" }).click();
  await expect(office.getByText("Aucune demande pour l’instant.")).toBeVisible();

  await page.reload();
  const code = (await page.locator("section[aria-labelledby=code] strong").innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{7}$/);
  await expect(page.getByText(/Vous gagnez 285 FCFA/)).toBeVisible();
  await expect.poll(() => page.locator("section[aria-labelledby=articles] img").first().evaluate((one: HTMLImageElement) => one.naturalWidth)).toBeGreaterThan(0);

  const visitor = await (await browser.newContext({ locale: "fr-FR", timezoneId: "Africa/Douala" })).newPage();
  await localApi(visitor);
  await visitor.goto(`${SITE}/fr/boutique/?revendeur=${code}`);
  const guide = visitor.locator("article", { hasText: "Guide de vente" });
  await expect(guide.locator("[data-now]")).toHaveText(/2\s850\sFCFA/);
  await guide.getByRole("button", { name: "Ajouter au panier" }).click();

  // Le prix monte : le panier garde celui du jour où l'article y est entré.
  await office.goto(`${ADMIN}/articles`);
  await office.waitForLoadState("networkidle");
  await office.getByRole("button", { name: "Modifier Guide de vente" }).click();
  await office.getByLabel("Prix, en FCFA").fill("5000");
  await office.getByRole("button", { name: "Enregistrer" }).click();
  await expect(office.getByText("5 000 FCFA · PDF")).toBeVisible();
  await visitor.goto(`${SITE}/fr/panier/`);
  await expect(visitor.locator("[data-total]")).toHaveText(/2\s850\sFCFA/);
  await expect(visitor.getByText(/^Prix du .* gardé/)).toBeVisible();
  const href = (await visitor.getByRole("link", { name: "Continuer avec mon compte" }).getAttribute("href"))!.replace("https://dashboard.zendaya.tech", DASHBOARD);

  await signUp(visitor, "Paul", "paul@exemple.com");
  await visitor.goto(href);
  await expect(visitor).toHaveURL(`${DASHBOARD}/commande`);
  await expect(visitor.getByText(`Code revendeur ${code}`)).toBeVisible();
  await expect(visitor.getByText(/2\s850\sFCFA/).first()).toBeVisible();
  // Le paiement se demande ici : aucune page du service ne s'ouvre.
  await expect(visitor.getByLabel("Numéro qui paie")).toBeVisible();
  // Partir vers le compte ne vide pas le panier.
  await visitor.goto(`${SITE}/fr/panier/`);
  await expect(visitor.locator("[data-total]")).toHaveText(/2\s850\sFCFA/);
});

test("une adresse inconnue montre une vraie page", async ({ page, request }) => {
  for (const [url, title] of [[`${SITE}/fr/perdue`, "Cette page n’existe pas"], [`${SITE}/en/lost`, "This page does not exist"], [`${DASHBOARD}/perdue`, "Cette page n’existe pas."], [`${ADMIN}/perdue`, "Cette page n’existe pas."]]) {
    const answer = await page.goto(url!);
    expect(answer!.status(), url).toBe(404);
    await expect(page.getByRole("heading", { name: title }), url).toBeVisible();
  }
  const broken = await request.get(`${DASHBOARD}/%zz`);
  expect(broken.status()).toBe(400);
  expect(await broken.text()).toContain("Demande illisible");
});

test("l'IA du site : la réponse s'affiche en texte, une panne laisse l'équipe joignable", async ({ page }) => {
  let broken = false;
  await page.route("https://api.zendaya.tech/api/site/ask", (route) => (broken ? route.abort() : route.fulfill({ json: { answer: "<b>Serval</b> suffit." }, headers: { "access-control-allow-origin": "*" } })));
  await page.goto(`${SITE}/fr/`);
  const ask = page.locator("#ia");
  await ask.getByLabel("Votre question").fill("Quelle offre ?");
  await ask.getByRole("button", { name: "Envoyer la question" }).click();
  await expect(ask.getByText("<b>Serval</b> suffit.")).toBeVisible();
  broken = true;
  await ask.getByRole("button", { name: "Que sait faire Kora ?" }).click();
  await expect(ask.getByText("L’IA ne répond pas pour le moment.")).toBeVisible();
  await expect(ask.getByRole("link", { name: "Écrire à l’équipe" })).toBeVisible();
});

test("la bulle : une discussion qui se suit, se garde d'une page à l'autre et s'efface", async ({ page }) => {
  const sent: URLSearchParams[] = [];
  await page.route("https://api.zendaya.tech/**", (route) => {
    if (!route.request().url().endsWith("/api/site/ask")) return route.abort();
    sent.push(new URLSearchParams(route.request().postData() ?? ""));
    return route.fulfill({ json: { answer: sent.length === 1 ? "<b>Kora</b> est un navigateur." : "Il est gratuit." }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto(`${SITE}/fr/`);
  await page.getByRole("button", { name: /Besoin d’aide/ }).click();
  const chat = page.getByRole("dialog", { name: "Assistant Zendaya" });
  await chat.getByLabel("Votre message").fill("Kora ?");
  await expect(chat.getByText("6 / 500")).toBeVisible();
  await chat.getByLabel("Votre message").press("Enter");
  await expect(chat.getByText("<b>Kora</b> est un navigateur.")).toBeVisible();
  await page.goto(`${SITE}/fr/services/`);
  await expect(chat.getByText("<b>Kora</b> est un navigateur.")).toBeVisible();
  await chat.getByLabel("Votre message").fill("Combien ?");
  await chat.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(chat.getByText("Il est gratuit.")).toBeVisible();
  expect(sent[1]!.get("before")).toContain("Visiteur : Kora ?");
  await chat.getByRole("button", { name: "Réduire la discussion" }).click();
  await expect(chat.getByLabel("Votre message")).toBeHidden();
  await chat.getByRole("button", { name: "Agrandir la discussion" }).click();
  await chat.getByRole("button", { name: "Nouvelle discussion" }).click();
  await expect(chat.getByText("Il est gratuit.")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
  await page.getByRole("button", { name: "Demander à l’assistant" }).click();
  await expect(chat).toBeVisible();
});

test("le compte : le message reçu, le moyen de paiement, le portrait pour le site", async ({ page, request }) => {
  await signUp(page, "Lina", "lina@exemple.com");
  await page.goto(`${DASHBOARD}/abonnements`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Choisir Zendaya Serval" }).click();
  const pay = page.getByRole("dialog", { name: "Zendaya Serval" });
  await expect(pay.getByText("Orange Money", { exact: true })).toBeVisible();
  await expect(pay.getByText("MTN MoMo", { exact: true })).toHaveCount(0);
  // On paie pour soi ; les places en plus se demandent.
  await expect(pay.getByLabel("Personnes")).toHaveCount(0);
  await pay.getByRole("button", { name: "Ajouter des personnes" }).click();
  await expect(pay.getByLabel("Personnes")).toHaveValue("2");
  await expect(pay.getByText(/^5\s000\sFCFA$/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pay).toBeHidden();
  // Une offre choisie sur le site arrive ici, la fenêtre ouverte avec ses choix.
  await page.goto(`${DASHBOARD}/acheter#offre=lion&mois=12&personnes=2`);
  const lion = page.getByRole("dialog", { name: "Zendaya Lion" });
  await expect(lion.getByLabel("Durée")).toContainText("12 mois");
  await expect(lion.getByText(/^200\s000\sFCFA$/)).toBeVisible();
  // Sans être connecté : on se connecte d'abord, et la fenêtre s'ouvre ensuite.
  const session = await page.context().cookies();
  await page.context().clearCookies();
  await page.goto(`${DASHBOARD}/acheter#offre=caracal&mois=3`);
  await expect(page).toHaveURL(`${DASHBOARD}/connexion`);
  await signIn(page, DASHBOARD, "lina@exemple.com");
  await expect(page.getByRole("dialog", { name: "Zendaya Caracal" }).getByLabel("Durée")).toContainText("3 mois");
  await page.context().addCookies(session);
  await page.goto(`${DASHBOARD}/paiements`);
  await expect(page.getByText("Vous n’avez encore rien payé.")).toBeVisible();

  const site = { origin: "https://zendaya.tech" };
  expect(await (await page.request.get(`${DASHBOARD}/moi`, { headers: site })).json()).toEqual({ name: "Lina", avatar: null });
  expect(await (await request.get(`${DASHBOARD}/moi`, { headers: site })).json()).toBeNull();
  expect((await page.request.get(`${DASHBOARD}/moi`, { headers: { origin: "https://ailleurs.exemple" } })).status()).toBe(403);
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

test("deux comptes sur le même appareil : passer de l'un à l'autre, chez Kora aussi, puis sortir", async ({ page, context }) => {
  const shared = () => page.waitForResponse((answer) => answer.url().endsWith("/auth/keep") && answer.request().method() === "POST");
  let kept = shared();
  await signIn(page, DASHBOARD, "karim@exemple.com");
  expect((await kept).status()).toBe(200);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Votre compte" }).click();
  await page.getByRole("menuitem", { name: "Ajouter un compte" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Adresse e-mail").fill("sofia@exemple.com");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  kept = shared();
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Sofia" })).toBeVisible();
  expect((await kept).status()).toBe(200);

  // Un second onglet suit le compte choisi dans le premier.
  const second = await context.newPage();
  await second.goto(DASHBOARD);
  await second.waitForLoadState("networkidle");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Votre compte" }).click();
  await page.getByRole("menuitem", { name: "Passer au compte karim@exemple.com" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Karim" })).toBeVisible();
  await expect(second.getByRole("heading", { name: "Bonjour Karim" })).toBeVisible();
  await second.close();

  // Kora et les applications proposent les deux, sans mot de passe.
  const kora = `${API}/api/browser/auth/authorize?challenge=${"a".repeat(43)}&state=${"b".repeat(30)}&device=PC-ESSAI`;
  await page.goto(kora);
  await expect(page.getByRole("heading", { name: "Choisissez un compte" })).toBeVisible();
  await expect(page.getByText("karim@exemple.com")).toBeVisible();
  await expect(page.getByText("sofia@exemple.com")).toBeVisible();

  await page.goto(`${DASHBOARD}/connexion`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: /Karim.*Ouvert en ce moment/ })).toBeVisible();
  await page.getByRole("button", { name: /^Sofia/ }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Sofia" })).toBeVisible();

  // Sortir de l'un laisse l'autre, et retire le premier de la page de Kora.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Votre compte" }).click();
  await page.getByRole("menuitem", { name: "Se déconnecter", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Choisissez un compte" })).toBeVisible();
  await expect(page.getByText("karim@exemple.com")).toBeVisible();
  await expect(page.getByText("sofia@exemple.com")).toHaveCount(0);
  await page.goto(kora);
  await expect(page.getByText("karim@exemple.com")).toBeVisible();
  await expect(page.getByText("sofia@exemple.com")).toHaveCount(0);
  await page.goto(`${DASHBOARD}/connexion`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Déconnecter karim@exemple.com de cet appareil" }).click();
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
  await page.goto(kora);
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
});

test("les statistiques : la période change, chaque partie se lit", async ({ page }) => {
  await page.context().addCookies(desk);
  await page.goto(`${ADMIN}/statistiques`);
  await page.waitForLoadState("networkidle");
  for (const name of ["Paiements", "Abonnements", "Inscriptions", "Intelligence artificielle"]) await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.getByRole("figure").filter({ hasText: "Quand les gens s’inscrivent" })).toContainText("le moment le plus actif");
  const joined = page.getByRole("figure").filter({ hasText: "Nouveaux comptes" });
  await expect(joined).toContainText("sur 30 jours");
  await page.getByRole("link", { name: "12 mois" }).click();
  await expect(joined).toContainText("sur 12 mois");
  await expect(page.getByRole("link", { name: "12 mois" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "30 jours" })).not.toHaveAttribute("aria-current");
  await page.getByText("Voir les chiffres en tableau").click();
  await expect(page.getByRole("columnheader", { name: "Mois" })).toBeVisible();
});

test("les six cases : coller un code avec un espace, le voir refusé, puis un code de secours", async ({ page }) => {
  const boxes = page.locator("input[name=otp] ~ [aria-hidden]");
  await signIn(page, DASHBOARD, "nadia@exemple.com");
  const field = page.getByLabel("Code", { exact: true });
  await field.fill("123 45");
  await expect(boxes).toHaveText(["1", "2", "3", "4", "5", ""]);
  await field.press("Backspace");
  await field.pressSequentially("5x69");
  await expect(field).toHaveValue("123456");
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByText("Code de double authentification incorrect.")).toBeVisible();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await page.getByRole("button", { name: "Téléphone perdu ? Utiliser un code de secours" }).click();
  await page.getByLabel("Code de secours", { exact: true }).fill(rescue);
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Nadia" })).toBeVisible();

  // Les mêmes cases sur la page de Kora et des applications.
  await page.context().clearCookies();
  await page.goto(`${API}/api/browser/auth/authorize?challenge=${"a".repeat(43)}&state=${"b".repeat(30)}&device=PC-ESSAI`);
  await page.getByLabel("Adresse e-mail").fill("nadia@exemple.com");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByLabel("Code", { exact: true }).pressSequentially("12 34567");
  await expect(page.locator("#six b")).toHaveText(["1", "2", "3", "4", "5", "6"]);
  await page.getByRole("button", { name: "Téléphone perdu ? Utiliser un code de secours" }).click();
  await expect(page.locator("#six b").first()).toBeHidden();
  await expect(page.locator("input[name=otp]")).toHaveValue("");
});

test("ne plus demander le code ici : la connexion et l'appareil se gardent ensemble", async ({ page }) => {
  await signIn(page, DASHBOARD, "nadia@exemple.com");
  await expect.poll(() => code(secret, 1), { timeout: 40_000 }).not.toBe(given);
  await page.getByLabel(/^Code/).fill(code(secret, 1));
  await page.getByLabel("Ne plus demander de code ici pendant 30 jours").check();
  await page.getByRole("button", { name: "Suivant" }).click();
  await expect(page.getByRole("heading", { name: "Bonjour Nadia" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Votre compte" }).click();
  await page.getByRole("menuitem", { name: "Se déconnecter", exact: true }).click();
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
  await signIn(page, DASHBOARD, "nadia@exemple.com");
  await expect(page.getByRole("heading", { name: "Bonjour Nadia" })).toBeVisible();
});

test("offrir un abonnement, et rendre à tous leur part d'IA", async ({ page }) => {
  await page.context().addCookies(desk);
  page.on("dialog", (question) => question.accept());
  await page.goto(`${ADMIN}/abonnements`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/^Adresses e-mail/).fill("karim@exemple.com\npersonne@exemple.com");
  await pick(page, page.getByLabel("Durée"), "3 mois");
  await page.getByRole("button", { name: "Offrir l’abonnement" }).click();
  await expect(page.getByText(/Aucun compte n'a l'adresse personne@exemple.com/)).toBeVisible();
  await page.getByLabel(/^Adresses e-mail/).fill("karim@exemple.com");
  await page.getByRole("button", { name: "Offrir l’abonnement" }).click();
  await expect(page.getByText("Offert", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Modifier l’abonnement de Karim" }).click();
  await expect(page.getByText("0 % utilisés cette semaine")).toBeVisible();
  await page.goto(`${ADMIN}/ia`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Remettre tout le monde à zéro" }).click();
  await expect(page.getByText("Personne n’avait rien utilisé")).toBeVisible();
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
  await page.getByRole("menuitem", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Hello Karim" })).toBeVisible();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  for (const path of ["/", "/profil", "/securite", "/applications", "/abonnements", "/paiements", "/notifications", "/revendeur", "/achats", "/aide"]) {
    await page.goto(DASHBOARD + path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});
