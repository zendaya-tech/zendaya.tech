import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CART, cartUrl, readCart, SHOP, sizeOf } from "../cart";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { amount, useT } from "../i18n";
import { METHODS } from "../methods";
import { getCheckout, placeOrder, type CartLine } from "../server/purchases";
import * as ui from "../ui";
import { euros, useZone } from "../zone";

export const Route = createFileRoute("/_app/commande")({
  component: Commande,
  loader: () => getCheckout(),
});

/** Le même arrondi que l'API et le site. */
const cents = (price: number) => Math.ceil(price / 655.957) * 100 - 1;

function Commande() {
  const t = useT();
  const { products, methods } = Route.useLoaderData();
  const { email, phone } = getRouteApi("/_app").useLoaderData();
  const [cart, setCart] = useState<CartLine[] | null>(null);
  const [method, setMethod] = useState(methods[0]?.id);
  const [sent, setSent] = useState<number | null>(null);
  const { busy, error, run } = useAction();
  const zone = useZone();
  const key = useRef("");
  useEffect(() => {
    key.current = crypto.randomUUID();
    setCart(readCart());
  }, []);

  const known = new Map(products.map((one) => [one.id, one]));
  const lines = (cart ?? []).flatMap((line) => {
    const product = known.get(line.id);
    return product ? [{ ...line, product }] : [];
  });
  const gone = cart !== null && lines.length < cart.length;
  const delivery = lines.some(({ product }) => !product.file);
  const online = !delivery && methods.length > 0;
  // Un moyen qui n'encaisse que des FCFA montre des FCFA.
  const inEuros = zone !== null && zone !== "cfa" && (!online || methods.find(({ id }) => id === method)?.euros === true);
  const money = (of: { price: number; count: number }[]) => (inEuros ? euros(of.reduce((sum, one) => sum + cents(one.price) * one.count, 0)) : amount(of.reduce((sum, one) => sum + one.price * one.count, 0)));
  const total = money(lines.map(({ product, count }) => ({ price: product.price, count })));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = {
      key: key.current, cart: lines.map(({ id, option, count }) => ({ id, option, count })), contact: read(event, "contact"), place: read(event, "place"), note: read(event, "note"),
      currency: inEuros ? "eur" as const : "xaf" as const, ...(online && method ? { method } : {}),
    };
    const made = await run(() => placeOrder({ data }));
    if (!made) return;
    sessionStorage.removeItem(CART);
    if (made.url) window.location.assign(made.url);
    else setSent(made.number);
  }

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
            {lines.map(({ id, option, count, product }) => (
              <li className={ui.row} key={`${id} ${option}`}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{count > 1 ? `${count} × ` : ""}{product.name}{option ? `, ${option}` : ""}</span>
                  {product.file ? <span className={ui.listText}>{product.file.type} · {sizeOf(product.file.size)}</span> : null}
                </span>
                <span className="text-[14.5px] font-[560] text-z-ink">{money([{ price: product.price, count }])}</span>
              </li>
            ))}
          </ul>
          <p className="m-0 flex flex-wrap justify-between gap-3 border-t border-z-line pt-4 text-[16px] text-z-ink">
            <span>{t(delivery ? "Total, sans la livraison" : "Total")}</span><strong className="font-[620]">{total}</strong>
          </p>
          <div className={ui.form}>
            {online ? (
              <fieldset className="m-0 grid gap-2 border-0 p-0">
                <legend className={`${ui.fieldLabel} mb-2 p-0`}>{t("Moyen de paiement")}</legend>
                <div className="flex flex-wrap gap-2.5">
                  {methods.map((one) => (
                    <label key={one.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-z-line-strong px-4 text-[14px] font-[520] text-z-ink transition-colors hover:bg-z-surface-2 has-checked:border-z-violet has-checked:bg-z-violet/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-z-violet">
                      <input type="radio" className="sr-only" name="moyen" value={one.id} checked={method === one.id} onChange={() => setMethod(one.id)} />
                      <span className="size-3.5 rounded-full" style={{ background: METHODS[one.id].color }} aria-hidden="true" />
                      {t(METHODS[one.id].name)}{one.test ? ` (${t("Essai").toLowerCase()})` : ""}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : <Field label={t("Téléphone ou e-mail")} name="contact" defaultValue={phone ? `+${phone}` : email} maxLength={120} />}
            {delivery ? <Field label={t("Pays, ville et quartier")} name="place" maxLength={200} autoComplete="street-address" /> : null}
            {online ? null : <Field label={t("Une précision ? (facultatif)")} name="note" maxLength={500} required={false} />}
          </div>
          <p className={ui.note}>
            {t(online ? "Vous payez sur une page sécurisée. Vos fichiers s’ouvrent dans Mes achats dès que le paiement est confirmé."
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
