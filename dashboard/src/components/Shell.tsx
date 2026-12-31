import logo from "@zendaya/theme/logo.png";
import { Link } from "@tanstack/react-router";
import { MAX, type Opened } from "../accounts";
import { signOut, switchTo } from "../server/switch";
import { Face } from "./ChooseAccount";
import { announce } from "./device";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { useId, useState } from "react";
import { usePrefs, useSetPref, useT } from "../i18n";
import * as ui from "../ui";
import type { CSSProperties, ReactNode } from "react";
import type { Account } from "../server/account";
import { VerifyBanner } from "./VerifyBanner";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/**
 * Les sections du compte.
 *
 * `tint` colore la pastille de l'icône ; `keywords` sert à la recherche
 * de la barre supérieure, pour qu'« mot de passe » trouve Sécurité.
 */
const nav = [
  {
    to: "/",
    label: "Vue d’ensemble",
    tint: "#5b32ce",
    keywords: "accueil compte résumé produits",
    icon: (
      <>
        <rect x="2.5" y="2.5" width="6" height="6" rx="1.5" />
        <rect x="11.5" y="2.5" width="6" height="6" rx="1.5" />
        <rect x="2.5" y="11.5" width="6" height="6" rx="1.5" />
        <rect x="11.5" y="11.5" width="6" height="6" rx="1.5" />
      </>
    ),
  },
  {
    to: "/profil",
    label: "Profil",
    tint: "#1f8a5f",
    keywords: "nom photo adresse e-mail téléphone numéro whatsapp identité informations",
    icon: (
      <>
        <circle cx="10" cy="6.6" r="3.4" />
        <path d="M3.6 17c.7-3.3 3.2-5 6.4-5s5.7 1.7 6.4 5" />
      </>
    ),
  },
  {
    to: "/securite",
    label: "Sécurité",
    tint: "#2c6bd4",
    keywords: "mot de passe double authentification sessions appareils",
    icon: (
      <>
        <path d="M10 2.6 16 5v4.6c0 3.7-2.4 6.6-6 7.8-3.6-1.2-6-4.1-6-7.8V5Z" />
        <path d="m7.6 10 1.7 1.7 3.1-3.4" />
      </>
    ),
  },
  {
    to: "/applications",
    label: "Applications",
    tint: "#0f8f9e",
    keywords: "accès autorisations connectées révoquer forge ujamora domilix",
    icon: (
      <>
        <path d="M8.4 11.6a3.6 3.6 0 0 1 0-5.1l2.4-2.4a3.6 3.6 0 0 1 5.1 5.1l-1 1" />
        <path d="M11.6 8.4a3.6 3.6 0 0 1 0 5.1l-2.4 2.4a3.6 3.6 0 0 1-5.1-5.1l1-1" />
      </>
    ),
  },
  {
    to: "/achats",
    label: "Mes achats",
    tint: "#a8480f",
    keywords: "boutique commande fichier télécharger pdf produit panier t-shirt",
    icon: <path d="M4.2 6.5h11.6l.8 10.3H3.4ZM7 6.5V6a3 3 0 0 1 6 0v.5" />,
  },
  {
    to: "/abonnements",
    label: "Abonnements",
    tint: "#b5651d",
    keywords: "offres paiement serval caracal lion tarif",
    icon: (
      <>
        <path d="M3 7.5h14M3 7.5v7.8A1.7 1.7 0 0 0 4.7 17h10.6a1.7 1.7 0 0 0 1.7-1.7V7.5M3 7.5 4.8 3.6h10.4L17 7.5" />
      </>
    ),
  },
  {
    to: "/paiements",
    label: "Paiements",
    tint: "#2f7d4f",
    keywords: "reçu facture historique orange money mtn momo carte argent",
    icon: (
      <>
        <rect x="2.6" y="4.6" width="14.8" height="10.8" rx="2" />
        <path d="M2.6 8.4h14.8M5.8 12.2h3" />
      </>
    ),
  },
  {
    to: "/revendeur",
    label: "Revendeur",
    tint: "#0f7a6c",
    keywords: "revendre commission code lien gagner argent parrain client",
    icon: (
      <>
        <path d="M3 9.2V4.6A1.6 1.6 0 0 1 4.6 3h4.6a2 2 0 0 1 1.4.6l5.8 5.8a2 2 0 0 1 0 2.8l-4.2 4.2a2 2 0 0 1-2.8 0L3.6 10.6A2 2 0 0 1 3 9.2Z" />
        <path d="M6.8 6.8h.01" strokeWidth="2.6" />
      </>
    ),
  },
  {
    to: "/aide",
    label: "Aide",
    tint: "#b0560c",
    keywords: "question problème message contact support demande help",
    icon: (
      <>
        <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-4 3v-3.1A2.5 2.5 0 0 1 3 11.5Z" />
        <path d="M7 7.2h6M7 10h4" />
      </>
    ),
  },
] as const;

/**
 * Recherche dans le compte.
 *
 * Elle ne va chercher que les sections déclarées ci-dessus : c'est une
 * vraie navigation, pas une décoration. Sur téléphone, elle prend toute la
 * barre quand on touche la loupe.
 */
function Recherche({ open, close }: { open: boolean; close: () => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const listId = useId();
  const terme = query.trim().toLowerCase();

  const resultats = terme
    ? nav.filter(
        (item) =>
          t(item.label).toLowerCase().includes(terme) ||
          item.keywords.includes(terme),
      )
    : [];

  return (
    <div className={`relative min-w-0 max-w-[720px] flex-1 md:mx-auto ${open ? "" : "max-md:hidden"}`}>
      <svg
        className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 stroke-z-soft"
        viewBox="0 0 20 20"
        fill="none"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="8.8" cy="8.8" r="5.6" />
        <path d="m13 13 4 4" />
      </svg>

      <input
        ref={(input) => { if (open) input?.focus(); }}
        className={ui.searchBox}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("Rechercher dans le compte")}
        aria-label={t("Rechercher dans le compte")}
        aria-controls={listId}
      />

      {terme ? (
        <ul
          id={listId}
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 m-0 list-none overflow-hidden rounded-[20px] bg-z-surface p-2 shadow-[0_6px_24px_rgba(32,33,36,0.2)]"
        >
          {resultats.length === 0 ? (
            <li className="px-4 py-3 text-[14px] text-z-muted">
              {t("Aucune section ne correspond.")}
            </li>
          ) : (
            resultats.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex min-h-11 items-center gap-3 rounded-full px-3 text-[14px] text-z-ink no-underline hover:bg-z-surface-2 hover:text-z-ink"
                  onClick={() => { setQuery(""); close(); }}
                >
                  <span
                    className={ui.navIcon}
                    style={{ "--tint": item.tint } as CSSProperties}
                  >
                    <Icon>{item.icon}</Icon>
                  </span>
                  {t(item.label)}
                </Link>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

/** Cinq onglets tiennent sur un téléphone : le reste est dans le menu du compte. */
const TABS = 5;

function Bell({ fresh }: { fresh: number }) {
  const t = useT();
  return (
    <Link to="/notifications" className={`${ui.iconBtn} relative no-underline`} aria-label={fresh > 0 ? t("Notifications, {count} nouvelles", { count: fresh }) : t("Notifications")}>
      <svg width="21" height="21" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 8.4a5 5 0 0 1 10 0c0 4.2 1.6 5.2 1.6 5.2H3.4S5 12.6 5 8.4ZM8.4 16.4a1.8 1.8 0 0 0 3.2 0" />
      </svg>
      {fresh > 0 ? (
        <span className="absolute top-1 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-z-danger px-1 text-[11px] font-[640] text-white" aria-hidden="true">{fresh > 9 ? "9+" : fresh}</span>
      ) : null}
    </Link>
  );
}

const moon = <path d="M16.5 11.8A6.8 6.8 0 0 1 8.2 3.5a6.8 6.8 0 1 0 8.3 8.3Z" />;
const sun = <><circle cx="10" cy="10" r="3.4" /><path d="M10 2.5v1.6M10 15.9v1.6M2.5 10h1.6M15.9 10h1.6M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M15.3 4.7l-1.1 1.1M5.8 14.2l-1.1 1.1" /></>;
const globe = <><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2 2 3 4.3 3 7s-1 5-3 7c-2-2-3-4.3-3-7s1-5 3-7Z" /></>;
const exit = <path d="M8 3.5H5A1.5 1.5 0 0 0 3.5 5v10A1.5 1.5 0 0 0 5 16.5h3M12.5 13 16 9.8l-3.5-3.2M16 9.8H7.5" />;

const plus = <path d="M10 4v12M4 10h12" />;

/** Changer de compte ou sortir : rechargement complet, la page suivante est servie avec d'autres cookies. */
async function move(job: () => Promise<unknown>, to: string) {
  try {
    await job();
  } catch (problem) {
    // Rien n'a changé : la personne doit le savoir, surtout si elle voulait sortir.
    return window.alert(problem instanceof Error ? problem.message : "Réessayez dans un instant.");
  }
  announce();
  window.location.assign(to);
}

/** Le logo Zendaya, en lien vers le site. `label` dit où l'on est. */
export function Brand({ label }: { label: string }) {
  return (
    <a
      className="flex flex-none items-center gap-2.5 text-[17px] leading-none font-[600] text-z-ink no-underline hover:text-z-ink"
      href="https://zendaya.tech"
      aria-label="Zendaya Technology, accueil"
    >
      <img src={logo} alt="" width={34} height={34} className="size-[34px]" />
      <span>
        Zendaya <span className="font-[400] text-z-muted">{label}</span>
      </span>
    </a>
  );
}

/** Portrait, et le menu qu'il ouvre : les autres comptes de l'appareil d'abord, comme on change de profil. */
function Compte({ account, others }: { account: Account; others: Opened[] }) {
  const t = useT();
  const { language, dark } = usePrefs();
  const setPref = useSetPref();
  return (
    <Menu>
      <MenuButton className={ui.iconBtn} aria-label={t("Votre compte")}>
        {account.avatarUrl ? (
          <img className={ui.avatar} src={account.avatarUrl} alt="" width={36} height={36} />
        ) : (
          <span className={ui.avatar}>{account.initials}</span>
        )}
      </MenuButton>
      <MenuItems transition anchor={{ to: "bottom end", gap: 6, padding: 12 }} className={ui.menu}>
        <div className="mb-1 grid gap-0.5 border-b border-z-line px-3 pt-2 pb-3">
          <strong className={`${ui.truncate} text-[15px] font-[560]`}>{account.name}</strong>
          <span className={`${ui.truncate} text-[13px] text-z-muted`}>{account.email}</span>
        </div>
        {others.map((one) => (
          <MenuItem key={one.id}>
            <button type="button" className={ui.menuItem} aria-label={t("Passer au compte {email}", { email: one.email })}
              onClick={() => void move(() => switchTo({ data: { id: one.id } }), "/")}>
              <Face of={one} />
              <span className="grid min-w-0">
                <span className={ui.truncate}>{one.name}</span>
                <span className={`${ui.truncate} text-[12.5px] text-z-muted`}>{one.email}</span>
              </span>
            </button>
          </MenuItem>
        ))}
        {others.length < MAX - 1 ? (
          <MenuItem>
            <Link to="/connexion" search={{ autre: true }} className={ui.menuItem}>
              <Icon>{plus}</Icon>
              {t("Ajouter un compte")}
            </Link>
          </MenuItem>
        ) : null}
        <div className="my-1 border-t border-z-line" />
        <MenuItem>
          <Link to="/profil" className={ui.menuItem}>
            <Icon>{nav[1].icon}</Icon>
            {t("Gérer mon profil")}
          </Link>
        </MenuItem>
        {nav.slice(TABS).map((item) => (
          <MenuItem key={item.to}>
            <Link to={item.to} className={ui.menuItem}>
              <Icon>{item.icon}</Icon>
              {t(item.label)}
            </Link>
          </MenuItem>
        ))}
        <MenuItem>
          <button type="button" className={ui.menuItem} onClick={() => void setPref("theme", dark ? "light" : "dark")}>
            <Icon>{dark ? sun : moon}</Icon>
            {t(dark ? "Thème clair" : "Thème sombre")}
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button" className={ui.menuItem} onClick={() => void setPref("langue", language === "en" ? "fr" : "en")}>
            <Icon>{globe}</Icon>
            {language === "en" ? "Français" : "English"}
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button" className={ui.menuItem} onClick={() => void move(() => signOut({ data: {} }), "/connexion")}>
            <Icon>{exit}</Icon>
            {t("Se déconnecter")}
          </button>
        </MenuItem>
        {others.length > 0 ? (
          <MenuItem>
            <button type="button" className={ui.menuItem} onClick={() => void move(() => signOut({ data: { everyone: true } }), "/connexion")}>
              <Icon>{exit}</Icon>
              {t("Se déconnecter de tous les comptes")}
            </button>
          </MenuItem>
        ) : null}
      </MenuItems>
    </Menu>
  );
}

export function Shell({ account, others, fresh, mail, children }: { account: Account; others: Opened[]; fresh: number; mail: boolean; children: ReactNode }) {
  const t = useT();
  const [searching, setSearching] = useState(false);
  const close = () => setSearching(false);
  return (
    <div className={ui.shell}>
      <header className={ui.topbar}>
        <div className={searching ? "max-md:hidden" : "max-md:mr-auto"}>
          <Brand label={t("Compte")} />
        </div>

        <Recherche open={searching} close={close} />

        {searching ? (
          <button type="button" className={`${ui.iconBtn} md:hidden`} aria-label={t("Fermer la recherche")} onClick={close}>
            <Icon><path className="stroke-current" d="m5 5 10 10M15 5 5 15" /></Icon>
          </button>
        ) : (
          <button type="button" className={`${ui.iconBtn} md:hidden`} aria-label={t("Rechercher")} onClick={() => setSearching(true)}>
            <Icon><path className="stroke-current" d="M8.8 3.2a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2ZM13 13l4 4" /></Icon>
          </button>
        )}

        <div className={`flex items-center gap-1 ${searching ? "max-md:hidden" : ""}`}>
          <Bell fresh={fresh} />
          <Compte account={account} others={others} />
        </div>
      </header>
      {account.emailVerified ? null : <VerifyBanner email={account.email} mail={mail} />}

      <div className={ui.body}>
        <nav className={ui.side} aria-label={t("Sections du compte")}>
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className={ui.navLink}
              activeProps={{ className: "is-active" }}
              style={{ "--tint": item.tint } as CSSProperties}
            >
              <span className={ui.navIcon}>
                <Icon>{item.icon}</Icon>
              </span>
              {t(item.label)}
            </Link>
          ))}
        </nav>

        <main className={ui.main}>{children}</main>
      </div>

      <nav className={ui.tabs} aria-label={t("Sections du compte")}>
        {nav.slice(0, TABS).map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.to === "/" }}
            className={ui.tab}
            activeProps={{ className: "is-active" }}
          >
            <span className={ui.tabIcon}>
              <Icon>{item.icon}</Icon>
            </span>
            {t(item.to === "/" ? "Accueil" : item.to === "/abonnements" ? "Offres" : item.label)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
