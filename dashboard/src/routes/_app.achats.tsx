import { createFileRoute } from "@tanstack/react-router";
import { SHOP, sizeOf } from "../cart";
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

function Achats() {
  const t = useT();
  const { purchases, apps } = Route.useLoaderData();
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
              <span className={ui.listText}>{one.date}</span>
            </span>
            <span className={`${stateOf(one).look} ${ui.rowState}`}>{t(stateOf(one).label)}</span>
          </header>
          <ul className="m-0 grid list-none gap-3 border-t border-z-line p-0 pt-4">
            {one.lines.map((line) => (
              <li className={ui.row} key={`${line.id} ${line.option}`}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{line.count > 1 ? `${line.count} × ` : ""}{line.name}{line.option ? `, ${line.option}` : ""}</span>
                  {line.file ? <span className={ui.listText}>{line.file.type} · {sizeOf(line.file.size)}</span> : null}
                </span>
                {line.file?.url ? <a className={ui.btn} href={line.file.url} aria-label={t("Télécharger {name}", { name: line.name })}>{t("Télécharger")}</a> : null}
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
