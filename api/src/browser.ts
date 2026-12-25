/**
 * /api/browser : tout ce que Kora demande à Zendaya.
 *
 *   auth/…     se connecter avec son compte Zendaya
 *   account/…  profil, mot de passe, appareils connectés
 *   sync/…     favoris, Espaces et réglages d'un PC à l'autre
 *   backups/…  les copies des jours d'avant
 *   apps/…     les données des applications, d'un appareil à l'autre
 *   teams/…    les équipes, leurs rôles et leurs codes d'invitation
 *   shop/…     la boutique : regarder, proposer, vérifier, noter, acheter
 */

import { Accounts, profile } from "./accounts.ts";
import { json, readBody, readJson, Refusal, word, type Call, type Reply, type Route } from "./http.ts";
import { appId, readChanges, readRoles, type Apps } from "./apps.ts";
import type { Market } from "./market.ts";
import { donePage, signInPage, thanksPage, wrongPage, type Asked } from "./page.ts";
import type { SyncStore } from "./sync.ts";

const MAX_CONTENT = 5_000_000;
const MAX_AVATAR = 700_000;

function asked(params: URLSearchParams): Asked {
  const [challenge, state] = [params.get("challenge") ?? "", params.get("state") ?? ""];
  if (!/^[\w-]{43}$/.test(challenge) || !/^[\w-]{20,100}$/.test(state))
    throw new Refusal(400, "Cette adresse est incomplète. Recommence depuis Kora.");
  return { challenge, state, device: (params.get("device") ?? "").trim().slice(0, 60) || "un PC" };
}

/** Le mot de passe ne passe pas par word() : on n'en rogne pas les espaces. */
function asPassword(value: unknown): string {
  if (typeof value !== "string" || value === "") throw new Refusal(400, "Il manque ton mot de passe.");
  return value;
}

const deviceOf = (value: unknown) =>
  (typeof value === "string" ? value : "").trim().slice(0, 60) || "un navigateur";

/** Une page de connexion répond par une page, pas par du JSON. */
const asPage = (run: (call: Call) => Promise<Reply> | Reply) => async (call: Call) => {
  try {
    return await run(call);
  } catch (error) {
    if (error instanceof Refusal) return wrongPage(error.message, error.status);
    throw error;
  }
};

export function browserRoutes(accounts: Accounts, sync: SyncStore, apps: Apps, market: Market, host: string): Route[] {
  const me = (call: Call) => accounts.session(call.req);
  const user = (call: Call) => me(call).user_id;
  const app = (call: Call) => appId(call.url.searchParams.get("app"));
  const free = (value: unknown, max: number) => (typeof value === "string" ? value : "").trim().slice(0, max);
  const done = json({ ok: true });

  const authorize = asPage(async ({ req, ip }) => {
    if (!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"))
      throw new Refusal(415, "Formulaire attendu.");
    const form = new URLSearchParams(await readBody(req, 5_000));
    const ask = asked(form);
    const create = form.get("mode") === "creer";
    const [name, email, password] = [form.get("name") ?? "", form.get("email") ?? "", form.get("password") ?? ""];
    try {
      const user = create
        ? await accounts.signUp(ip, word(name, "ton nom", 80), email, password)
        : await accounts.signIn(ip, email, password);
      const code = accounts.code(user, ask.challenge, ask.device);
      const query = new URLSearchParams({ code, state: ask.state });
      return { status: 303, headers: { location: `/api/browser/auth/done?${query}` } };
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return signInPage(ask, { create, name, email, error: error.message, status: error.status });
    }
  });

  return [
    // --- Connexion ---
    ["GET", /^\/auth\/authorize$/, asPage(({ url }) =>
      signInPage(asked(url.searchParams), { create: url.searchParams.get("mode") === "creer" }))],
    ["POST", /^\/auth\/authorize$/, authorize],
    ["GET", /^\/auth\/done$/, () => donePage()],
    // Le tableau de bord est à nous : il ouvre une session directement, sans
    // le détour par le code. Kora, lui, garde PKCE ci-dessus. Les limites
    // d'essais sont les mêmes : elles vivent dans signIn et signUp.
    ["POST", /^\/auth\/sign-in$/, async ({ req, ip }) => {
      const body = await readJson(req);
      const user = await accounts.signIn(ip, word(body.email, "ton adresse", 200), asPassword(body.password));
      return json(accounts.open(user, deviceOf(body.device)));
    }],
    ["POST", /^\/auth\/sign-up$/, async ({ req, ip }) => {
      const body = await readJson(req);
      const user = await accounts.signUp(
        ip,
        word(body.name, "ton nom", 80),
        word(body.email, "ton adresse", 200),
        asPassword(body.password),
      );
      return json(accounts.open(user, deviceOf(body.device)));
    }],
    ["POST", /^\/auth\/token$/, async ({ req }) => {
      const { code, verifier } = await readJson(req);
      return json(accounts.exchange(word(code, "code", 100), word(verifier, "verifier", 200)));
    }],
    ["POST", /^\/auth\/refresh$/, async ({ req }) =>
      json(accounts.refresh(word((await readJson(req)).refresh, "refresh", 100)))],
    ["POST", /^\/auth\/logout$/, (call) => {
      const session = me(call);
      accounts.leave(session.user_id, session.id);
      return done;
    }],

    // --- Compte ---
    ["GET", /^\/account$/, (call) => json(profile(accounts.user(me(call).user_id)))],
    ["PATCH", /^\/account$/, async (call) => {
      const { user_id } = me(call);
      return json(accounts.rename(user_id, word((await readJson(call.req)).name, "ton nom", 80)));
    }],
    ["PUT", /^\/account\/avatar$/, async (call) => {
      const { user_id } = me(call);
      const { picture } = await readJson(call.req, MAX_AVATAR + 1_000);
      // Une image réduite par Kora ; le SVG, qui peut contenir du code, est refusé.
      if (picture !== null && !(typeof picture === "string" && picture.length <= MAX_AVATAR
        && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(picture)))
        throw new Refusal(400, "Une image PNG ou JPEG de 500 Ko au plus.");
      return json(accounts.setAvatar(user_id, picture));
    }],
    ["POST", /^\/account\/password$/, async (call) => {
      const session = me(call);
      const body = await readJson(call.req);
      if (typeof body.old !== "string" || typeof body.new !== "string") throw new Refusal(400, "Il manque un mot de passe.");
      await accounts.changePassword(session, body.old, body.new);
      return done;
    }],
    ["POST", /^\/account\/delete$/, async (call) => {
      const session = me(call);
      const { password } = await readJson(call.req);
      if (typeof password !== "string") throw new Refusal(400, "Il manque ton mot de passe.");
      await accounts.remove(session, password);
      return done;
    }],
    ["GET", /^\/account\/sessions$/, (call) => json({ sessions: accounts.sessions(me(call)) })],
    ["DELETE", /^\/account\/sessions\/(\d{1,15})$/, (call) => {
      accounts.leave(me(call).user_id, Number(call.parts[0]));
      return done;
    }],

    // --- Synchronisation et sauvegardes ---
    ["GET", /^\/sync$/, (call) => {
      const { searchParams } = call.url;
      return json(sync.others(me(call).user_id, searchParams.get("device") ?? "", searchParams.get("tag") ?? ""));
    }],
    ["PUT", /^\/sync\/([0-9a-f]{12})$/, async (call) => {
      const { user_id } = me(call);
      const { name, content } = await readJson(call.req, MAX_CONTENT);
      if (typeof content !== "object" || content === null) throw new Refusal(400, "Il manque : content.");
      return json(sync.put(user_id, call.parts[0]!, word(name, "name", 60), content));
    }],
    ["DELETE", /^\/sync\/([0-9a-f]{12})$/, (call) => {
      sync.forget(me(call).user_id, call.parts[0]!);
      return done;
    }],
    ["GET", /^\/backups$/, (call) => json({ backups: sync.backups(me(call).user_id) })],
    ["GET", /^\/backups\/(\d{1,15})$/, (call) => json(sync.backup(me(call).user_id, Number(call.parts[0])))],

    // --- Applications ---
    ["POST", /^\/apps\/sync$/, async (call) => {
      const who = user(call);
      const body = await readJson(call.req, MAX_CONTENT);
      const [team, after] = [body.team ?? null, body.after ?? 0];
      if ((team !== null && !Number.isSafeInteger(team)) || !Number.isSafeInteger(after)) throw new Refusal(400, "Demande mal écrite.");
      return json(apps.sync(who, appId(body.app), team as number | null, after as number, readChanges(body.changes)));
    }],
    ["GET", /^\/teams\/(\d{1,15})\/wait$/, async (call) => {
      const after = Number(call.url.searchParams.get("after")) || 0;
      return json(await apps.wait(user(call), Number(call.parts[0]), after, 25_000, call.req.socket));
    }],
    ["GET", /^\/teams$/, (call) => json({ team: apps.mine(user(call), app(call)) })],
    ["POST", /^\/teams$/, async (call) => {
      const who = user(call);
      const body = await readJson(call.req);
      return json(apps.createTeam(who, appId(body.app), word(body.name, "le nom de l'équipe", 60), readRoles(body.roles)));
    }],
    ["POST", /^\/teams\/join$/, async (call) => {
      const who = user(call);
      const body = await readJson(call.req);
      return json(apps.join(who, body.app === undefined ? null : appId(body.app), word(body.code, "le code", 40)));
    }],
    ["PUT", /^\/teams\/(\d{1,15})\/roles$/, async (call) => {
      const who = user(call);
      return json(apps.setRoles(who, Number(call.parts[0]), readRoles((await readJson(call.req)).roles)));
    }],
    ["POST", /^\/teams\/(\d{1,15})\/invites$/, async (call) => {
      const who = user(call);
      return json(apps.invite(who, Number(call.parts[0]), word((await readJson(call.req)).role, "le rôle", 30)));
    }],
    ["PATCH", /^\/teams\/(\d{1,15})\/members\/(\d{1,15})$/, async (call) => {
      const who = user(call);
      const { role } = await readJson(call.req);
      return json(apps.setRole(who, Number(call.parts[0]), Number(call.parts[1]), word(role, "le rôle", 30)));
    }],
    ["DELETE", /^\/teams\/(\d{1,15})\/members\/(\d{1,15})$/, (call) => {
      apps.leave(user(call), Number(call.parts[0]), Number(call.parts[1]));
      return done;
    }],
    ["GET", /^\/apps$/, (call) => json({ apps: apps.packages(user(call)) })],
    ["GET", /^\/apps\/package$/, (call) => json(apps.package(user(call), app(call)))],
    ["PUT", /^\/apps\/package$/, async (call) => {
      const [who, id] = [user(call), app(call)];
      apps.putPackage(who, id, await readJson(call.req, MAX_CONTENT));
      return done;
    }],
    ["DELETE", /^\/apps\/package$/, (call) => {
      apps.dropPackage(user(call), app(call));
      return done;
    }],

    // --- Boutique ---
    ["GET", /^\/shop\/addons$/, async () => json({ addons: await market.list(), paying: market.till !== null })],
    ["GET", /^\/shop\/addons\/([a-z0-9-]+)$/, async (call) => ({
      headers: { "content-type": "application/zip" },
      body: await market.file(call.req.headers.authorization ? user(call) : null, call.parts[0]!),
    })],
    ["GET", /^\/shop\/addons\/([a-z0-9-]+)\/reviews$/, ({ parts }) => json({ reviews: market.reviews(parts[0]!) })],
    ["POST", /^\/shop\/addons\/([a-z0-9-]+)\/reviews$/, async (call) => {
      const who = user(call);
      const { stars, text } = await readJson(call.req);
      await market.review(who, call.parts[0]!, Number(stars), free(text, 1_000));
      return done;
    }],
    ["POST", /^\/shop\/addons\/([a-z0-9-]+)\/buy$/, async (call) => json(await market.buy(user(call), call.parts[0]!, host))],
    ["GET", /^\/shop\/orders\/([0-9a-f]{32})$/, async (call) => json(await market.order(user(call), call.parts[0]!))],
    // CinetPay prévient ici ; on lui redemande avant d'y croire.
    ["GET", /^\/shop\/paid$/, () => done],
    ["POST", /^\/shop\/paid$/, async ({ req }) => {
      const order = new URLSearchParams(await readBody(req, 20_000)).get("cpm_trans_id") ?? "";
      if (!/^[0-9a-f]{32}$/.test(order)) throw new Refusal(400, "Achat inconnu.");
      await market.settle(order);
      return done;
    }],
    ["GET", /^\/shop\/thanks$/, () => thanksPage()],
    ["POST", /^\/shop\/thanks$/, () => thanksPage()],
    ["GET", /^\/shop\/mine$/, (call) => json({ apps: market.mine(user(call)) })],
    ["POST", /^\/shop\/mine$/, async (call) => {
      const who = user(call);
      const body = await readJson(call.req, 7_500_000);
      const zip = Buffer.from(typeof body.zip === "string" ? body.zip : "", "base64");
      const offer = {
        name: word(body.name, "le nom", 60), about: free(body.about, 300),
        price: Number(body.price ?? 0), version: free(body.version, 20),
      };
      return json({ apps: await market.submit(who, word(body.id, "id", 60), offer, zip) });
    }],
    ["DELETE", /^\/shop\/mine\/([a-z0-9-]+)$/, (call) => {
      market.withdraw(user(call), call.parts[0]!);
      return done;
    }],
    ["GET", /^\/shop\/waiting$/, (call) => json({ apps: market.waiting(user(call)) })],
    ["GET", /^\/shop\/waiting\/([a-z0-9-]+)$/, (call) => ({
      headers: { "content-type": "application/zip" },
      body: market.waitingFile(user(call), call.parts[0]!),
    })],
    ["POST", /^\/shop\/waiting\/([a-z0-9-]+)$/, async (call) => {
      const who = user(call);
      const { accept, note, sha256 } = await readJson(call.req);
      market.judge(who, call.parts[0]!, accept === true, free(note, 300), free(sha256, 64));
      return done;
    }],
  ];
}
