import { useT } from "../i18n";
import * as ui from "../ui";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Apps } from "../components/Apps";
import { products } from "../products";
import { UsageCard } from "../components/UsageCard";
import { getAccount, getConnectedApps, getDevices, getUsage } from "../server/account";

export const Route = createFileRoute("/_app/")({
  component: Overview,
  loader: async () => {
    const [account, apps, devices, usage] = await Promise.all([getAccount(), getConnectedApps(), getDevices(), getUsage()]);
    return { account, apps, usage, devices: devices.length };
  },
});

/** Raccourcis sous l'identité. Sur téléphone, les onglets du bas suffisent. */
const raccourcis = [
  { to: "/securite", label: "Mot de passe" },
  { to: "/securite", label: "Appareils" },
  { to: "/applications", label: "Applications" },
  { to: "/abonnements", label: "Abonnements" },
  { to: "/profil", label: "Profil" },
] as const;

function Overview() {
  const t = useT();
  const { account, apps, devices, usage } = Route.useLoaderData();
  const firstName = account.name.split(" ")[0];

  // Masqué pour la visite en cours seulement : l'avertissement compte trop
  // pour disparaître d'un clic.
  const [alerteMasquee, setAlerteMasquee] = useState(false);
  const alerte = !account.twoFactor && !alerteMasquee;

  return (
    <>
      <section className="grid justify-items-center gap-1 pb-1 text-center md:pt-8">
        <Link
          to="/profil"
          className="relative mb-4 inline-grid no-underline"
          aria-label={t("Changer la photo de profil")}
        >
          {account.avatarUrl ? (
            <img
              className={ui.avatarHero}
              src={account.avatarUrl}
              alt=""
              width={112}
              height={112}
            />
          ) : (
            <span
              className={`${ui.avatarHero} bg-z-surface-2 text-[30px] md:text-[34px] font-[640] text-z-violet`}
            >
              {account.initials}
            </span>
          )}
          <span className="absolute bottom-0.5 right-0.5 grid size-8 place-items-center rounded-full border-2 border-z-bg bg-z-surface text-z-muted shadow-[0_1px_4px_rgba(32,33,36,0.25)]">
            <svg
              width="15"
              height="15"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M13.4 3.4a1.9 1.9 0 0 1 2.7 2.7L7.5 14.7l-3.5.8.8-3.5Z" />
            </svg>
          </span>
        </Link>

        <h1 className="m-0 text-[clamp(1.8rem,3.4vw,2.4rem)] font-[400] tracking-[-0.01em] text-z-ink">
          {t("Bonjour {name}", { name: firstName })}
        </h1>
        <p className="m-0 text-[15px] text-z-muted">{account.email}</p>

        <nav
          className="mt-6 flex flex-wrap justify-center gap-2.5 max-md:hidden"
          aria-label={t("Raccourcis")}
        >
          {raccourcis.map((item) => (
            <Link className={ui.chip} key={item.label} to={item.to}>
              {t(item.label)}
            </Link>
          ))}
        </nav>
      </section>

      {alerte ? (
        <div className={`${ui.cardWarn} gap-3`}>
          <div className="flex items-start gap-3.5">
            <span
              className="grid size-6 flex-none place-items-center rounded-full bg-z-warn text-[14px] font-[700] text-white"
              aria-hidden="true"
            >
              !
            </span>
            <div className="grid gap-1">
              <strong className="text-[16px] font-[560] text-z-ink">
                {t("Votre compte n’est pas protégé par la double authentification")}
              </strong>
              <p className={ui.note}>
                {t("Un mot de passe seul suffirait à ouvrir votre compte Zendaya et toutes les applications qui y sont liées.")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              className={`${ui.btnGhost} border-transparent`}
              onClick={() => setAlerteMasquee(true)}
            >
              {t("Ignorer")}
            </button>
            <Link className={ui.btn} to="/securite">
              {t("Activer")}
            </Link>
          </div>
        </div>
      ) : null}

      <section className={ui.section} aria-labelledby="etat">
        <h2 className={ui.sectionTitle} id="etat">
          {t("État du compte")}
        </h2>
        <ul className={ui.list}>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{t("Adresse e-mail")}</span>
              <span className={ui.listText}>
                {account.email} · {t("identifiant de connexion unique")}
              </span>
            </span>
            <span className={`${account.emailVerified ? ui.pillOk : ui.pillWarn} ${ui.rowState}`}>{t(account.emailVerified ? "Vérifiée" : "Non vérifiée")}</span>
            <Link className={ui.btnGhost} to="/profil">
              {t("Gérer")}
            </Link>
          </li>

          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{t("Numéro de téléphone")}</span>
              <span className={ui.listText}>{account.phone ? `+${account.phone}` : t("Pour être prévenu sur WhatsApp avant une échéance")}</span>
            </span>
            <Link className={ui.btnGhost} to="/profil" hash="telephone">
              {t(account.phone ? "Gérer" : "Ajouter")}
            </Link>
          </li>

          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{t("Double authentification")}</span>
              <span className={ui.listText}>
                {t(account.twoFactor ? "Un code en plus du mot de passe" : "Fortement recommandée")}
              </span>
            </span>
            <span className={`${account.twoFactor ? ui.pillOk : ui.pillWarn} ${ui.rowState}`}>
              {t(account.twoFactor ? "Activée" : "Non activée")}
            </span>
            <Link className={ui.btnGhost} to="/securite">
              {t(account.twoFactor ? "Gérer" : "Activer")}
            </Link>
          </li>

          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{t("Appareils")}</span>
              <span className={ui.listText}>
                {t(devices > 1 ? "{count} appareils connectés" : "{count} appareil connecté", { count: devices })}
              </span>
            </span>
            <Link className={ui.btnGhost} to="/securite">
              {t("Voir")}
            </Link>
          </li>
        </ul>
      </section>

      <UsageCard usage={usage} />

      <section className={ui.section} aria-labelledby="produits">
        <h2 className={ui.sectionTitle} id="produits">
          {t("Nos produits")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <article className={ui.productCard} key={product.slug}>
              <img className="size-12 flex-none rounded-[12px] object-contain" src={product.icon} alt="" width={48} height={48} />
              <div className="grid min-w-0 gap-1">
                <h3 className={ui.productName}>{product.name}</h3>
                <p className={ui.productText}>{t(product.tagline)}</p>
              </div>
              <a
                className={`${ui.btnGhost} justify-self-start`}
                href={product.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Ouvrir")}
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className={ui.section} aria-labelledby="apps">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <h2 className={ui.sectionTitle} id="apps">
            {t("Applications connectées")}
          </h2>
          <Link to="/applications" className={`${ui.link} text-[13.5px]`}>
            {t("Tout gérer")}
          </Link>
        </div>
        <Apps apps={apps} />
      </section>
    </>
  );
}
