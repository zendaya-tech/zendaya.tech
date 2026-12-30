import { Disclosure, DisclosureButton, DisclosurePanel } from "@headlessui/react";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { forgetCart, LEFT, SHOP, sizeOf } from "../cart";
import { amount, useT } from "../i18n";
import { getPurchases, type Purchase } from "../server/purchases";
import * as ui from "../ui";
import { euros } from "../zone";

export const Route = createFileRoute("/_app/achats")({
  component: Achats,
  loader: () => getPurchases(),
});

function stateOf({ status, pay }: Purchase): { label: string; look: string } {
  if (pay === "attente") return { label: "Paiement en attente", look: ui.pillWarn };
  if (status === "nouvelle") return { label: "Commande reçue", look: ui.pillWarn };
  if (status === "annulee") return { label: "Annulée", look: ui.pillWarn };
  return { label: pay === "payee" ? "Payé" : status === "livree" ? "Livrée" : "Confirmée", look: ui.pillOk };
}

/** Ce que l'article a coûté, du premier jour à aujourd'hui, et le prix payé ce jour-là. */
function Prices({ line }: { line: Purchase["lines"][number] }) {
  const t = useT();
  if (line.prices.length < 2) return null;
  return (
    <Disclosure as="div" className="grid gap-2">
      <DisclosureButton className={`${ui.btnText} group inline-flex items-center gap-1.5 justify-self-start text-[13.5px]`}>
        {t("Historique du prix")}
        <svg className="size-3.5 stroke-current transition-transform group-data-open:rotate-180" viewBox="0 0 16 16" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </DisclosureButton>
      <DisclosurePanel as="ul" className="m-0 grid list-none gap-1.5 rounded-[16px] bg-z-surface-2 p-4 text-[13.5px] text-z-muted">
        {line.prices.map((one, index) => (
          <li key={`${one.date} ${one.price} ${index}`} className="flex flex-wrap justify-between gap-3"><span>{one.date}</span><span className="font-[540] text-z-ink">{amount(one.price)}{index === line.prices.length - 1 ? ` · ${t("aujourd’hui")}` : ""}</span></li>
        ))}
        <li className="flex flex-wrap justify-between gap-3 border-t border-z-line pt-1.5 text-z-ink"><span>{t("Vous avez payé")}</span><strong className="font-[620]">{amount(line.price)}</strong></li>
      </DisclosurePanel>
    </Disclosure>
  );
}

function Achats() {
  const t = useT();
  const { purchases, apps } = Route.useLoaderData();
  // De retour de la page de paiement : le panier ne se vide que si c'est payé.
  useEffect(() => {
    const left = Number(sessionStorage.getItem(LEFT));
    const pay = purchases.find(({ id }) => id === left)?.pay;
    if (pay === "payee") forgetCart();
    if (pay !== "attente") sessionStorage.removeItem(LEFT);
  }, [purchases]);
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Mes achats")}</p>
          <h1 className={ui.pageTitle}>{t("Ce que vous avez acheté.")}</h1>
        </div>
        <a className={ui.btnGhost} href={`${SHOP}/boutique/`}>{t("Voir la boutique")}</a>
      </header>

      {purchases.length === 0 && apps.length === 0 ? <p className={ui.empty}>{t("Rien pour l’instant. Vos fichiers et vos commandes arrivent ici.")}</p> : null}
      {purchases.map((one) => (
        <article className={`${ui.card} gap-4`} key={one.id}>
          <header className={ui.row}>
            <span className={ui.listBody}>
              <h2 className={`${ui.listTitle} m-0`}>{t("Commande n° {number}", { number: one.id })} · {one.euros === null ? amount(one.total) : euros(one.euros)}</h2>
              <span className={ui.listText}>{one.date}{one.saved > 0 ? ` · ${t("{saved} économisés avec un code de revendeur", { saved: amount(one.saved) })}` : ""}</span>
            </span>
            <span className={`${stateOf(one).look} ${ui.rowState}`}>{t(stateOf(one).label)}</span>
          </header>
          <ul className="m-0 grid list-none gap-3 border-t border-z-line p-0 pt-4">
            {one.lines.map((line) => (
              <li className="grid gap-2" key={`${line.id} ${line.option}`}>
                <div className={ui.row}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{line.count > 1 ? `${line.count} × ` : ""}{line.name}{line.option ? `, ${line.option}` : ""}</span>
                  <span className={ui.listText}>{one.euros === null ? amount(line.price) : ""}{line.file ? `${one.euros === null ? " · " : ""}${line.file.type} · ${sizeOf(line.file.size)}` : ""}</span>
                </span>
                {line.file?.url ? <a className={ui.btn} href={line.file.url} aria-label={t("Télécharger {name}", { name: line.name })}>{t("Télécharger")}</a> : null}
                </div>
                <Prices line={line} />
              </li>
            ))}
          </ul>
        </article>
      ))}

      {apps.length > 0 ? (
        <section className={ui.section} aria-labelledby="kora">
          <h2 className={ui.sectionTitle} id="kora">{t("Applications de Kora")}</h2>
          <ul className={ui.list}>
            {apps.map((app) => (
              <li className={ui.listItem} key={`${app.name} ${app.date}`}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{app.name} · {amount(app.amount)}</span>
                  <span className={ui.listText}>{app.date} · {t("s’installe depuis la boutique de Kora")}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
