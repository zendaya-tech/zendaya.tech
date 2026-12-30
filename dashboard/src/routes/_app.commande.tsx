import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cartUrl, forgetCart, keptPrice, LEFT, readCart, readCode, reduced, SHOP, sizeOf } from "../cart";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { Done, localPhone, PayMethods, PayPhone, Waiting } from "../components/Pay";
import { amount, usePrefs, useT } from "../i18n";
import { checkCode, getCheckout, getPurchaseState, placeOrder, type CartLine } from "../server/purchases";
import * as ui from "../ui";
import { euros, useZone } from "../zone";

export const Route = createFileRoute("/_app/commande")({
  component: Commande,
  loader: () => getCheckout(),
});

/** Le même arrondi que l'API et le site. */
const cents = (price: number) => Math.ceil(price / 655.957) * 100 - 1;

/** Le code d'un revendeur : une petite réduction, trois fois par compte. */
function Code({ code, uses, saved, onChange }: { code: string; uses: number; saved: string; onChange: (code: string) => void }) {
  const t = useT();
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const { busy, error, run } = useAction();
  if (code) return (
    <div className={`${ui.row} rounded-[16px] bg-z-ok/[0.1] px-4 py-3`}>
      <span className={ui.listBody}><span className={ui.listTitle}>{t("Code revendeur {code}", { code })}</span><span className={ui.listText}>{t("Vous économisez {saved}.", { saved })}</span></span>
      <button type="button" className={ui.btnText} onClick={() => onChange("")}>{t("Retirer")}</button>
    </div>
  );
  if (!typing) return <button type="button" className={`${ui.btnText} justify-self-start`} onClick={() => setTyping(true)}>{t("J’ai un code de revendeur")}</button>;
  async function apply() {
    const wanted = typed.replace(/[^a-z0-9]/gi, "").toUpperCase();
    if (!wanted) return;
    await run(async () => {
      const message = await checkCode({ data: { code: wanted } });
      if (message) throw new Error(message);
      onChange(wanted);
      setTyping(false);
    });
  }
  return (
    <div className="grid gap-2">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1"><Field label={t("Code de revendeur")} value={typed} required={false} maxLength={16} autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false}
          onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void apply(); } }} /></div>
        <button type="button" className={`${ui.btnGhost} min-h-[52px]`} disabled={busy} onClick={() => void apply()}>{t("Appliquer")}</button>
      </div>
      <p className={ui.meta}>{t("Un code sert trois fois par compte. Il vous en reste {count}.", { count: uses })}</p>
      <Wrong>{error}</Wrong>
    </div>
  );
}

function Commande() {
  const t = useT();
  const { language } = usePrefs();
  const { products, methods, uses } = Route.useLoaderData();
  const { email, phone: known } = getRouteApi("/_app").useLoaderData();
  const [cart, setCart] = useState<CartLine[] | null>(null);
  const [code, setCode] = useState("");
  const [codeWrong, setCodeWrong] = useState("");
  const [method, setMethod] = useState(methods[0]?.id);
  const [phone, setPhone] = useState(localPhone(known));
  const [sent, setSent] = useState<number | null>(null);
  /** La demande partie sur le téléphone. */
  const [asked, setAsked] = useState<{ number: number; ussd: string; total: string } | null>(null);
  const [paid, setPaid] = useState(false);
  const { busy, error, run } = useAction();
  const zone = useZone();
  const key = useRef("");
  useEffect(() => {
    key.current = crypto.randomUUID();
    setCart(readCart());
    const wanted = readCode();
    if (wanted) checkCode({ data: { code: wanted } }).then((message) => (message ? setCodeWrong(message) : setCode(wanted)), () => {});
  }, []);

  const shelf = new Map(products.map((one) => [one.id, one]));
  const lines = (cart ?? []).flatMap((line) => {
    const product = shelf.get(line.id);
    if (!product) return [];
    const { price: full, since } = keptPrice(line, product);
    return [{ ...line, product, since, full, price: code ? reduced(full, product.resale_off) : full }];
  });
  const gone = cart !== null && lines.length < cart.length;
  const delivery = lines.some(({ product }) => !product.file);
  const online = !delivery && methods.length > 0;
  const picked = online ? methods.find(({ id }) => id === method) : undefined;
  // Un moyen qui n'encaisse que des FCFA montre des FCFA.
  const inEuros = zone !== null && zone !== "cfa" && (!online || picked?.euros === true);
  const money = (of: { price: number; count: number }[]) => (inEuros ? euros(of.reduce((sum, one) => sum + cents(one.price) * one.count, 0)) : amount(of.reduce((sum, one) => sum + one.price * one.count, 0)));
  const total = money(lines);
  const saved = lines.reduce((sum, one) => sum + (one.full - one.price) * one.count, 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = {
      key: key.current, cart: lines.map(({ id, option, count, quote }) => ({ id, option, count, ...(quote ? { quote } : {}) })), contact: read(event, "contact"), place: read(event, "place"), note: read(event, "note"),
      currency: inEuros ? "eur" as const : "xaf" as const, ...(online && method ? { method } : {}), ...(picked?.direct ? { phone } : {}),
      reseller: code, total: lines.reduce((sum, one) => sum + one.price * one.count, 0),
    };
    const made = await run(() => placeOrder({ data }));
    if (!made) return;
    if (made.url) {
      // Payé là-bas, le panier se vide au retour, dans Mes achats.
      sessionStorage.setItem(LEFT, String(made.number));
      window.location.assign(made.url);
    } else if (online) setAsked({ number: made.number, ussd: made.ussd, total });
    else {
      forgetCart();
      setSent(made.number);
    }
  }

  if (paid) return (
    <div className={`${ui.card} mx-auto w-full max-w-[520px] p-7!`}>
      <Done title={t("Merci, c’est payé.")}>
        <p className={ui.note}>{t("Vos fichiers vous attendent dans Mes achats.")}</p>
        <Link className={`${ui.btn} min-h-13 w-full`} to="/achats">{t("Voir mes achats")}</Link>
      </Done>
    </div>
  );
  if (asked && method) return (
    <div className={`${ui.card} mx-auto w-full max-w-[520px] p-7!`}>
      <Waiting phone={phone} method={method} ussd={asked.ussd} total={asked.total} check={() => getPurchaseState({ data: { id: asked.number } })}
        onPaid={() => { forgetCart(); setPaid(true); }} onBack={() => { key.current = crypto.randomUUID(); setAsked(null); }} />
    </div>
  );

  if (sent !== null) return (
    <>
      <header className={ui.head}><div><p className={ui.eyebrow}>{t("Boutique")}</p><h1 className={ui.pageTitle}>{t("Merci, votre commande est reçue.")}</h1></div></header>
      <div className={`${ui.card} justify-items-start gap-5`} role="status">
        <p className={ui.note}>{t("Commande n° {number}. L’équipe vous contacte bientôt pour le paiement. Vous la suivez dans Mes achats.", { number: sent })}</p>
        <Link className={ui.btn} to="/achats">{t("Voir mes achats")}</Link>
      </div>
    </>
  );

  return (
    <>
      <header className={ui.head}><div><p className={ui.eyebrow}>{t("Boutique")}</p><h1 className={ui.pageTitle}>{t("Votre commande")}</h1></div></header>
      {cart === null || zone === null ? <p className={ui.empty}>{t("Un instant…")}</p> : lines.length === 0 ? (
        <div className={`${ui.empty} grid justify-items-center gap-4`}>
          <span>{t("Votre panier est vide.")}</span>
          <a className={ui.btn} href={`${SHOP}/boutique/`}>{t("Voir la boutique")}</a>
        </div>
      ) : (
        <form className={`${ui.card} gap-6`} onSubmit={submit}>
          {gone ? <p className={ui.note}>{t("Un article n’est plus en vente : il a été retiré.")}</p> : null}
          <ul className="m-0 grid list-none gap-3 p-0">
            {lines.map(({ id, option, count, product, price, full, since }) => (
              <li className={ui.row} key={`${id} ${option}`}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{count > 1 ? `${count} × ` : ""}{product.name}{option ? `, ${option}` : ""}</span>
                  {product.file ? <span className={ui.listText}>{product.file.type} · {sizeOf(product.file.size)}</span> : null}
                  {since ? <span className={`${ui.listText} text-z-ok!`}>{t("Prix gardé du {date}. Aujourd’hui : {price}.", { date: since.toLocaleDateString(language === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long" }), price: money([{ price: product.price, count }]) })}</span> : null}
                </span>
                <span className="grid justify-items-end text-[14.5px] font-[560] text-z-ink">
                  {price < full ? <s className="text-[13px] font-[400] text-z-soft">{money([{ price: full, count }])}</s> : null}
                  {money([{ price, count }])}
                </span>
              </li>
            ))}
          </ul>
          {codeWrong && !code ? <p className={ui.note} role="status">{t(codeWrong)}</p> : null}
          <Code code={code} uses={uses} saved={saved === 0 ? amount(0) : inEuros ? euros(lines.reduce((sum, one) => sum + (cents(one.full) - cents(one.price)) * one.count, 0)) : amount(saved)} onChange={(next) => { setCode(next); setCodeWrong(""); }} />
          <p className="m-0 flex flex-wrap justify-between gap-3 border-t border-z-line pt-4 text-[16px] text-z-ink">
            <span>{t(delivery ? "Total, sans la livraison" : "Total")}</span><strong className="font-[620]">{total}</strong>
          </p>
          <div className={ui.form}>
            {online ? (
              <>
                <PayMethods methods={methods} value={method} name="moyen" onPick={setMethod} />
                {picked?.direct ? <PayPhone value={phone} onChange={setPhone} /> : null}
              </>
            ) : <Field label={t("Téléphone ou e-mail")} name="contact" defaultValue={known ? `+${known}` : email} maxLength={120} />}
            {delivery ? <Field label={t("Pays, ville et quartier")} name="place" maxLength={200} autoComplete="street-address" /> : null}
            {online ? null : <Field label={t("Une précision ? (facultatif)")} name="note" maxLength={500} required={false} />}
          </div>
          <p className={ui.note}>
            {t(picked?.direct ? "Vous validez sur votre téléphone. Vos fichiers s’ouvrent dans Mes achats dès que le paiement est confirmé." : online ? "Vous payez sur une page sécurisée. Vos fichiers s’ouvrent dans Mes achats dès que le paiement est confirmé."
              : "Vous ne payez rien maintenant. L’équipe vous contacte pour le paiement ; vos fichiers s’ouvrent dès qu’elle confirme.")}
          </p>
          <Wrong>{error}</Wrong>
          <div className="flex flex-wrap items-center gap-3">
            <button className={ui.btn} disabled={busy}>{online ? `${t("Payer")} · ${total}` : t("Envoyer la commande")}</button>
            <a className={ui.btnGhost} href={cartUrl(cart)}>{t("Changer le panier")}</a>
          </div>
        </form>
      )}
    </>
  );
}
