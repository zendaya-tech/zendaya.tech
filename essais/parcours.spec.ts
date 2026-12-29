import { readFile } from "node:fs/promises";
import { type Cookie, expect, type Page, test } from "@playwright/test";
import { ADMIN, API, code, DASHBOARD, PASSWORD, signIn, signUp, SITE, wide } from "./outils";

// Dans cet ordre : le premier compte créé est le propriétaire de la console (ZENDAYA_ADMINS=1).
test.describe.configure({ mode: "serial" });
const phone = { width: 375, height: 812 };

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
  // « Choisir » ouvre la fenêtre : la durée, les personnes, le total, puis le compte.
  await plans.getByRole("link", { name: "Choisir Caracal" }).click();
  const order = page.getByRole("dialog", { name: "Zendaya Caracal" });
  await expect(order.locator("[data-order-total]")).toHaveText(/^5\s000\sFCFA$/);
  await order.getByLabel(/^12 mois/).check();
  await order.getByRole("button", { name: "Une personne de plus" }).click();
  await expect(order.locator("[data-order-total]")).toHaveText(/^100\s000\sFCFA$/);
  await expect(order.getByRole("link", { name: "Continuer vers le paiement" })).toHaveAttribute("href", /\/acheter#offre=caracal&mois=12&personnes=2$/);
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
  for (const path of ["/fr/", "/en/", "/fr/projets/", "/fr/services/", "/fr/services/app-development/", "/fr/logos/", "/fr/abonnements/", "/fr/boutique/", "/fr/panier/", "/fr/about/", "/fr/cgu/", "/fr/kora/"]) {
    await page.goto(SITE + path);
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});

let secret = "";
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

  // Les clés d'un service, puis le moyen de paiement qu'il encaisse.
  await page.goto(`${ADMIN}/reglages`);
  await page.waitForLoadState("networkidle");
  const campay = page.locator("form", { has: page.getByRole("heading", { name: "CamPay" }) });
  await campay.getByLabel(/Jeton/).fill("un-jeton-invente-pour-les-essais");
  await campay.getByRole("button", { name: "Enregistrer" }).click();
  await expect(campay.getByPlaceholder("Se termine par sais")).toBeVisible();
  await page.getByLabel("Orange Money").selectOption("campay");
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
  for (const path of ["/", "/utilisateurs", "/abonnements", "/demandes", "/paiements", "/offres", "/articles", "/actualites", "/applications", "/ia", "/boutique", "/messages", "/reglages", "/journal"]) {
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
  await page.getByLabel(/^Lien/).fill("/boutique/");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByRole("heading", { name: /La boutique est ouverte/ })).toBeVisible();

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
  await visitor.getByRole("region", { name: "Actualités" }).getByRole("link", { name: "En savoir plus" }).click();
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
  await page.keyboard.press("Escape");
  await expect(pay).toBeHidden();
  // Une offre choisie sur le site arrive ici, la fenêtre ouverte avec ses choix.
  await page.goto(`${DASHBOARD}/acheter#offre=lion&mois=12&personnes=2`);
  const lion = page.getByRole("dialog", { name: "Zendaya Lion" });
  await expect(lion.getByLabel("Durée")).toHaveValue("12");
  await expect(lion.getByText(/^200\s000\sFCFA$/)).toBeVisible();
  // Sans être connecté : on se connecte d'abord, et la fenêtre s'ouvre ensuite.
  const session = await page.context().cookies();
  await page.context().clearCookies();
  await page.goto(`${DASHBOARD}/acheter#offre=caracal&mois=3&personnes=1`);
  await expect(page).toHaveURL(`${DASHBOARD}/connexion`);
  await signIn(page, DASHBOARD, "lina@exemple.com");
  await expect(page.getByRole("dialog", { name: "Zendaya Caracal" }).getByLabel("Durée")).toHaveValue("3");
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
  for (const path of ["/", "/profil", "/securite", "/applications", "/abonnements", "/paiements", "/notifications", "/aide"]) {
    await page.goto(DASHBOARD + path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(await wide(page), path).toBeLessThanOrEqual(0);
  }
});
