import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { PaymentsService } from "../src/payments/payments.service.js";
import { start } from "./start.js";

type Any = any;
const PASSWORD = "un bon secret";
const data = mkdtempSync(join(tmpdir(), "zendaya-reglages-"));
let server: Awaited<ReturnType<typeof start>>;
let db: PrismaService;
let [boss, awa] = ["", ""];

/** CamPay et Stripe, comme leur documentation les décrit. Rien ne sort de cette machine. */
const campay = { status: "", mute: false, amount: "0", calls: [] as { url: string; token: string; body: Any }[], order: "" };
const stripe = { paid: false, calls: [] as { url: string; token: string; body: URLSearchParams }[] };
const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url.startsWith("http://127.0.0.1")) return real(input, init);
  const token = String((init?.headers as Record<string, string>).authorization ?? "");
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  if (/^https:\/\/(www|demo)\.campay\.net\/api\//.test(url)) {
    if (!token.startsWith("Token bonne-cle")) return answer({ detail: "Invalid token." }, 401);
    campay.calls.push({ url, token, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.endsWith("/collect/")) {
      campay.order = campay.calls.at(-1)!.body.external_reference;
      if (campay.mute) throw new Error("coupure");
      if (campay.calls.at(-1)!.body.from.startsWith("23766")) return answer({ message: "Unsupported Carrier phone number", error_code: "ER102" }, 400);
      return answer({ reference: "ref-directe", ussd_code: "*126#", operator: "mtn" });
    }
    if (url.endsWith("/balance/")) return answer({ total_balance: 0 });
    if (url.endsWith("/get_payment_link/")) {
      campay.order = campay.calls.at(-1)!.body.external_reference;
      return answer({ link: "https://www.campay.net/pay/essai", reference: "ref-campay" });
    }
    if (!campay.status) return answer({ message: "Not found" }, 404);
    return answer({ reference: "ref-campay", status: campay.status, amount: campay.amount, currency: "XAF", external_reference: campay.order });
  }
  if (url.startsWith("https://api.stripe.com/v1/")) {
    const body = new URLSearchParams(String(init?.body ?? ""));
    stripe.calls.push({ url, token, body });
    if (init?.method === "POST") return answer({ id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1" });
    const made = stripe.calls.findLast((one) => one.body.has("client_reference_id"))!.body;
    return answer({
      id: "cs_1", status: stripe.paid ? "complete" : "open", payment_status: stripe.paid ? "paid" : "unpaid", currency: made.get("line_items[0][price_data][currency]"),
      amount_total: Number(made.get("line_items[0][price_data][unit_amount]")), client_reference_id: made.get("client_reference_id"),
    });
  }
  throw new Error(`pas de réseau : ${url}`);
};

async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await real(`${server.url}/api${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const signUp = async (name: string): Promise<string> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body.access;
const MINE = "/browser/account/payments";
const plan = async (access: string) => (await call("GET", "/browser/account/subscription", undefined, access)).body.subscription;

before(async () => {
  server = await start({ shopDir: data, owners: [1] });
  db = server.app.get(PrismaService);
  await signUp("boss");
  awa = await signUp("awa");
  boss = (await call("POST", "/admin/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
});
after(async () => {
  globalThis.fetch = real;
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

test("les moyens de paiement se règlent dans la console, et les clés n'en ressortent pas", async () => {
  assert.equal((await call("GET", "/admin/pay", undefined, awa)).status, 403);
  assert.deepEqual((await call("GET", MINE, undefined, awa)).body, { open: false, methods: [], payments: [] });
  assert.equal((await call("POST", MINE, { plan: "serval", method: "orange" }, awa)).status, 503);

  assert.equal((await call("PUT", "/admin/pay", { orange: "campay" }, boss)).status, 409, "pas de clé, pas de caisse");
  assert.equal((await call("PUT", "/admin/pay/providers/campay", { keys: {}, test: false }, boss)).status, 400);
  assert.equal((await call("PUT", "/admin/pay/providers/stripe", { keys: { secret: "pk_live_0123456789abc" }, test: false }, boss)).status, 400, "une clé publique");
  assert.equal((await call("PUT", "/admin/pay/providers/campay", { keys: { token: "mauvaise-cle" }, test: false }, boss)).status, 200);
  assert.equal((await call("POST", "/admin/pay/providers/campay/try", {}, boss)).status, 409);
  assert.equal((await call("PUT", "/admin/pay/providers/campay", { keys: { token: "bonne-cle-1234" }, test: false }, boss)).status, 200);
  assert.equal((await call("POST", "/admin/pay/providers/campay/try", {}, boss)).status, 200);
  assert.equal((await call("PUT", "/admin/pay", { carte: "cinetpay" }, boss)).status, 400, "CinetPay n'encaisse pas la carte ici");
  assert.equal((await call("PUT", "/admin/pay", { orange: "campay", mtn: "campay" }, boss)).status, 200);

  const { body } = await call("GET", "/admin/pay", undefined, boss);
  assert.equal(JSON.stringify(body).includes("bonne-cle"), false);
  assert.equal(body.providers.find((one: Any) => one.id === "campay").fields[0].end, "1234");
  assert.equal(Buffer.from((await db.payKey.findUniqueOrThrow({ where: { provider: "campay" } })).keys).includes("bonne-cle"), false, "chiffrée");
  assert.equal(JSON.stringify((await call("GET", "/admin/audit", undefined, boss)).body).includes("bonne-cle"), false);
  assert.deepEqual((await call("GET", MINE, undefined, awa)).body.methods.map((one: Any) => one.id), ["orange", "mtn"]);
});

test("CamPay encaisse : on lui redemande toujours, et un refus peut devenir un paiement", async () => {
  const bought = await call("POST", MINE, { plan: "serval", months: 1, method: "mtn" }, awa);
  assert.equal(bought.body.url, "https://www.campay.net/pay/essai");
  const { body: asked } = campay.calls.at(-1)!;
  assert.deepEqual([asked.payment_options, asked.currency, asked.external_reference.length], ["MOMO", "XAF", 36]);
  const notify = () => call("POST", "/payments/paid", { status: "SUCCESSFUL", external_reference: asked.external_reference });

  assert.equal((await notify()).status, 200);
  assert.equal(await plan(awa), null, "le message seul ne suffit pas");
  campay.status = "FAILED";
  await notify();
  assert.equal((await call("GET", MINE, undefined, awa)).body.payments[0].status, "refusee");
  [campay.status, campay.amount] = ["SUCCESSFUL", asked.amount];
  // CamPay peut aussi prévenir par une adresse.
  assert.equal((await real(`${server.url}/api/payments/paid?external_reference=${asked.external_reference}`)).status, 200);
  const once = await plan(awa);
  assert.equal(once.plan, "serval");
  await notify();
  assert.deepEqual(await plan(awa), once, "une seule prolongation");

  const { body } = await call("GET", "/admin/payments?method=mtn&provider=campay", undefined, boss);
  assert.deepEqual([body.total, body.payments[0].provider, body.payments[0].status], [1, "campay", "payee"]);
  assert.equal((await call("GET", "/admin/payments?provider=stripe", undefined, boss)).body.total, 0);
  const notices = (await call("GET", "/browser/account/notices", undefined, awa)).body.notices;
  assert.match(notices[0].title, /^Paiement reçu/);
});

test("le Mobile Money se paie sans quitter Zendaya", async () => {
  const lea = await signUp("lea");
  const buy = (phone: string, more: object = {}) => call("POST", MINE, { plan: "serval", method: "orange", phone, ...more }, lea);
  assert.equal((await call("GET", MINE, undefined, lea)).body.methods[0].direct, true);
  for (const phone of ["12", "222005934", "33612345678"]) assert.equal((await buy(phone)).status, 400, phone);
  assert.equal((await buy("660000000")).status, 400, "ni Orange ni MTN");
  assert.equal(await db.payment.count({ where: { user: { name: "lea" } } }), 0, "un refus ne laisse rien");

  Object.assign(campay, { status: "PENDING", amount: "2500" });
  const { body } = await buy("+237 6 72 00 59 34");
  assert.deepEqual([body.url, body.ussd], [null, "*126#"]);
  assert.deepEqual([campay.calls.at(-1)!.body.from, campay.calls.at(-1)!.body.amount], ["237672005934", "2500"]);
  const state = async (id: string, who = lea) => call("GET", `${MINE}/${id}/state`, undefined, who);
  assert.equal((await state(body.payment)).body.status, "attente");
  assert.equal((await state(body.payment, awa)).status, 404, "pas celui d'un autre");
  campay.status = "SUCCESSFUL";
  assert.equal((await state(body.payment)).body.status, "payee");
  assert.equal((await plan(lea)).plan, "serval");
  assert.equal((await db.payment.findUniqueOrThrow({ where: { id: body.payment } })).method, "mtn", "l'opérateur du numéro, pas celui coché");

  // La réponse se perd, mais la demande est partie : le message de CamPay donne la référence, et on la vérifie.
  campay.mute = true;
  const lost = (await buy("672005934")).body.payment;
  assert.equal((await state(lost)).body.status, "attente");
  const notify = (order: string) => call("POST", "/payments/paid", { external_reference: order, reference: "ref-directe" });
  const other = campay.order;
  campay.order = "une-autre-commande";
  await notify(other);
  assert.equal((await state(lost)).body.status, "attente", "la référence d'une autre commande ne paie rien, et ne refuse rien");
  campay.order = other;
  await notify(other);
  assert.equal((await state(lost)).body.status, "payee");
  campay.mute = false;

  const codes = [];
  for (let n = 0; n < 6; n += 1) codes.push((await buy("672005934")).status);
  assert.equal(codes.at(-1), 429, "on ne fait pas sonner un téléphone sans fin");
});

test("un compte d'essai ne sert qu'à l'équipe", async () => {
  assert.equal((await call("PUT", "/admin/pay/providers/stripe", { keys: { secret: "sk_test_0123456789abc" }, test: false }, boss)).status, 200);
  await call("PUT", "/admin/pay", { carte: "stripe" }, boss);
  assert.deepEqual((await call("GET", MINE, undefined, awa)).body.methods.map((one: Any) => one.id), ["orange", "mtn"]);
  assert.equal((await call("POST", MINE, { plan: "serval", method: "carte" }, awa)).status, 503);

  const member = (await call("POST", "/browser/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
  assert.deepEqual((await call("GET", MINE, undefined, member)).body.methods.at(-1), { id: "carte", test: true, euros: true, direct: false });
  const bought = await call("POST", MINE, { plan: "serval", method: "carte" }, member);
  assert.equal(bought.body.url, "https://checkout.stripe.com/c/pay/cs_1");
  const { body: asked } = stripe.calls.at(-1)!;
  assert.deepEqual([asked.get("line_items[0][price_data][currency]"), asked.get("client_reference_id")], ["xaf", bought.body.payment]);
  const amount = (await db.payment.findUniqueOrThrow({ where: { id: bought.body.payment } })).amount;
  assert.equal(asked.get("line_items[0][price_data][unit_amount]"), String(amount), "des francs, pas des centimes");

  stripe.paid = true;
  // Personne ne revient sur la page : l'API redemande d'elle-même.
  await server.app.get(PaymentsService).sweep(3_600_000);
  const paid = await db.payment.findUniqueOrThrow({ where: { id: bought.body.payment } });
  assert.deepEqual([paid.status, paid.test], ["payee", true]);
  const real = await db.payment.aggregate({ where: { status: "payee", test: false }, _sum: { amount: true } });
  assert.equal((await call("GET", "/admin/metrics", undefined, boss)).body.revenue, real._sum.amount, "un essai n'est pas un revenu");
  // Une autre nouvelle de Stripe, qui ne nous concerne pas.
  assert.equal((await call("POST", "/payments/paid", { type: "customer.created", data: { object: {} } })).status, 200);
  assert.equal((await call("POST", "/payments/paid", { rien: true })).status, 400);
});

test("l'administrateur écrit à tout le monde", async () => {
  await call("POST", "/browser/account/notices/seen", {}, awa);
  assert.equal((await call("POST", "/admin/notices", { title: "Bonjour", text: "À tous" }, awa)).status, 403);
  assert.equal((await call("POST", "/admin/notices", { title: "Bonjour", text: "À tous", path: "https://ailleurs.test" }, boss)).status, 400);
  const sent = await call("POST", "/admin/notices", { title: "Bonjour", text: "À tous", path: "/abonnements" }, boss);
  assert.equal(sent.status, 200);
  assert.deepEqual((await call("GET", "/browser/account/notices/fresh", undefined, awa)).body, { fresh: 1 });
  const [first] = (await call("GET", "/browser/account/notices", undefined, awa)).body.notices;
  assert.deepEqual([first.title, first.team, first.fresh], ["Bonjour", true, true]);
  await call("POST", "/browser/account/notices/seen", {}, awa);
  assert.deepEqual((await call("GET", "/browser/account/notices/fresh", undefined, awa)).body, { fresh: 0 });
  assert.equal((await call("GET", "/admin/notices", undefined, boss)).body.messages[0].read, 1);

  const late = await signUp("tard");
  assert.equal((await call("GET", "/browser/account/notices", undefined, late)).body.notices.length, 0, "arrivé après");
  assert.equal((await call("DELETE", `/admin/notices/${sent.body.id}`, undefined, boss)).status, 200);
  assert.equal((await call("GET", "/browser/account/notices", undefined, awa)).body.notices.some((one: Any) => one.title === "Bonjour"), false);
});

test("le service d'e-mails se règle dans la console, sans montrer son mot de passe", async () => {
  const mail = { host: "127.0.0.1", port: 1, user: "contact", password: "tres-secret", from: "Zendaya <contact@exemple.com>" };
  assert.deepEqual((await call("GET", "/browser/auth/options")).body, { mail: false });
  assert.equal((await call("PUT", "/admin/mail", mail, awa)).status, 403);
  assert.equal((await call("PUT", "/admin/mail", { ...mail, from: "a@b.com\r\nBcc: x@y.com" }, boss)).status, 400);
  assert.equal((await call("PUT", "/admin/mail", mail, boss)).status, 200);
  assert.deepEqual((await call("GET", "/browser/auth/options")).body, { mail: true });
  const { body } = await call("GET", "/admin/mail", undefined, boss);
  assert.equal(JSON.stringify(body).includes("tres-secret"), false);
  assert.deepEqual(body.server, { host: "127.0.0.1", port: 1, user: "contact", from: "Zendaya <contact@exemple.com>" });
  assert.equal((await call("PUT", "/admin/mail", { ...mail, password: "", port: 2 }, boss)).status, 200, "l'ancien mot de passe reste");
  assert.equal((await call("PUT", "/admin/mail", { ...mail, password: "", host: "autre.test" }, boss)).status, 400, "mais ne part pas chez un autre");
  assert.equal((await call("POST", "/admin/mail/try", {}, boss)).status, 409, "personne ne répond");
  assert.equal((await call("DELETE", "/admin/mail", undefined, boss)).status, 200);
  assert.deepEqual((await call("GET", "/browser/auth/options")).body, { mail: false });
});

test("la bande du site : les actualités du jour, des liens sûrs, l'administrateur seul", async () => {
  const shown = async () => (await call("GET", "/site/news")).body.news as Any[];
  assert.deepEqual((await shown()).map(({ url }) => url), ["/abonnements/"]);
  assert.equal((await call("POST", "/admin/news", { text: "Kora 2 est là" }, awa)).status, 403);
  for (const url of ["javascript:alert(1)", "//ailleurs.exemple", "/\\ailleurs.exemple", "http://exemple.com", "tel:12", "mailto:a@b?cc=c@d", "#autre"])
    assert.equal((await call("POST", "/admin/news", { text: "Kora 2 est là", url }, boss)).status, 400, url);

  const { id } = (await call("POST", "/admin/news", { text: "Kora 2 est là", text_en: "Kora 2 is here", url: "/kora/", color: "#c62828", button: true, label: "Installer", label_en: "Install", until: "2099-01-31" }, boss)).body;
  for (const wrong of [{ color: "red" }, { color: "#fff;}" }, { button: "oui" }])
    assert.equal((await call("POST", "/admin/news", { text: "Kora 2 est là", ...wrong }, boss)).status, 400, JSON.stringify(wrong));
  assert.deepEqual((await shown())[0], { id, text: "Kora 2 est là", text_en: "Kora 2 is here", url: "/kora/", color: "#c62828", button: true, label: "Installer", label_en: "Install" });
  await call("PUT", `/admin/news/${id}`, { text: "Kora 2 est là", url: "tel:+237672005934", until: "2020-01-31" }, boss);
  assert.equal((await shown()).length, 1);
  assert.deepEqual((await call("GET", "/admin/news", undefined, boss)).body.news[0], { id, text: "Kora 2 est là", text_en: "", url: "tel:+237672005934", color: "#5b32ce", button: false, label: "", label_en: "", until: "2020-01-31", over: true });
  assert.equal((await call("DELETE", `/admin/news/${id}`, undefined, boss)).status, 200);
  assert.equal((await call("DELETE", `/admin/news/${id}`, undefined, boss)).status, 404);
});

test("une offre créée dans la console arrive entière sur le site, et une seule est conseillée", async () => {
  const made = { slug: "leopard", code: "LE", name: "Zendaya Léopard", summary: "Entre les deux.", summary_en: "In between.", benefits: ["Un avantage"], benefits_en: ["One benefit"], price: 7000, world: 1699, ai_weekly: 4_000_000, featured: true };
  assert.equal((await call("POST", "/admin/plans", made, boss)).status, 200);
  const plans = (await call("GET", "/plans")).body.plans as Any[];
  assert.deepEqual(plans.filter((one) => one.featured).map(({ slug }) => slug), ["leopard"]);
  assert.deepEqual(plans.at(-1), { ...made, euros: 1099, retired: false });
  assert.deepEqual(plans.slice(0, 3).map(({ euros, world }) => [euros, world]), [[399, 599], [799, 1199], [1599, 2499]]);
});
