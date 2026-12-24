/**
 * /api/browser : tout ce que Kora demande à Zendaya.
 *
 *   auth/…     se connecter avec son compte Zendaya
 *   account/…  profil, mot de passe, appareils connectés
 *   sync/…     favoris, Espaces et réglages d'un PC à l'autre
 *   backups/…  les copies des jours d'avant
 *   shop/…     la boutique d'addons (publique)
 */

import { Accounts, profile } from "./accounts.ts";
import { json, readBody, readJson, Refusal, word, type Call, type Reply, type Route } from "./http.ts";
import { donePage, signInPage, wrongPage, type Asked } from "./page.ts";
import type { Shop } from "./shop.ts";
import type { SyncStore } from "./sync.ts";

const MAX_CONTENT = 5_000_000;
const MAX_AVATAR = 700_000;

function asked(params: URLSearchParams): Asked {
  const [challenge, state] = [params.get("challenge") ?? "", params.get("state") ?? ""];
  if (!/^[\w-]{43}$/.test(challenge) || !/^[\w-]{20,100}$/.test(state))
    throw new Refusal(400, "Cette adresse est incomplète. Recommence depuis Kora.");
  return { challenge, state, device: (params.get("device") ?? "").trim().slice(0, 60) || "un PC" };
}

/** Une page de connexion répond par une page, pas par du JSON. */
const asPage = (run: (call: Call) => Promise<Reply> | Reply) => async (call: Call) => {
  try {
    return await run(call);
  } catch (error) {
    if (error instanceof Refusal) return wrongPage(error.message, error.status);
    throw error;
  }
};

export function browserRoutes(accounts: Accounts, sync: SyncStore, shop: Shop): Route[] {
  const me = (call: Call) => accounts.session(call.req);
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

    // --- Boutique ---
    ["GET", /^\/shop\/addons$/, async () => json({ addons: await shop.list() })],
    ["GET", /^\/shop\/addons\/([a-z0-9-]+)$/, async ({ parts }) => ({
      headers: { "content-type": "application/zip" },
      body: await shop.file(parts[0]!),
    })],
  ];
}
