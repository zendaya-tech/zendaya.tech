import logo from "@zendaya/theme/logo.png";
import { Link } from "@tanstack/react-router";
import { signOut } from "../server/auth";
import { useId, useRef, useState } from "react";
import * as ui from "../ui";
import type { CSSProperties, ReactNode } from "react";
import type { Account } from "../server/account";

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
    keywords: "nom photo adresse e-mail identité informations",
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
    to: "/abonnements",
    label: "Abonnements",
    tint: "#b5651d",
    keywords: "offres factures paiement serval caracal lion tarif",
    icon: (
      <>
        <path d="M3 7.5h14M3 7.5v7.8A1.7 1.7 0 0 0 4.7 17h10.6a1.7 1.7 0 0 0 1.7-1.7V7.5M3 7.5 4.8 3.6h10.4L17 7.5" />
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
  const [query, setQuery] = useState("");
  const listId = useId();
  const terme = query.trim().toLowerCase();

  const resultats = terme
    ? nav.filter(
        (item) =>
          item.label.toLowerCase().includes(terme) ||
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
        placeholder="Rechercher dans le compte"
        aria-label="Rechercher dans le compte Zendaya"
        aria-controls={listId}
      />

      {terme ? (
        <ul
          id={listId}
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 m-0 list-none overflow-hidden rounded-[20px] bg-z-surface p-2 shadow-[0_6px_24px_rgba(32,33,36,0.2)]"
        >
          {resultats.length === 0 ? (
            <li className="px-4 py-3 text-[14px] text-z-muted">
              Aucune section ne correspond.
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
                  {item.label}
                </Link>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

const exit = <path d="M8 3.5H5A1.5 1.5 0 0 0 3.5 5v10A1.5 1.5 0 0 0 5 16.5h3M12.5 13 16 9.8l-3.5-3.2M16 9.8H7.5" />;

async function leave() {
  await signOut();
  // Rechargement complet : le cookie vient d’être effacé, la page suivante
  // doit être servie sans session.
  window.location.assign("/connexion");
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

/** Portrait, et le menu qu'il ouvre. Le navigateur le ferme d'un clic dehors ou avec Échap. */
function Compte({ account }: { account: Account }) {
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button type="button" className={ui.iconBtn} popoverTarget="menu-compte" aria-label="Votre compte">
        {account.avatarUrl ? (
          <img className={ui.avatar} src={account.avatarUrl} alt="" width={36} height={36} />
        ) : (
          <span className={ui.avatar}>{account.initials}</span>
        )}
      </button>
      <div ref={menu} id="menu-compte" popover="auto" className={ui.menu}>
        <div className="mb-1 grid gap-0.5 border-b border-z-line px-3 pt-2 pb-3">
          <strong className={`${ui.truncate} text-[15px] font-[560]`}>{account.name}</strong>
          <span className={`${ui.truncate} text-[13px] text-z-muted`}>{account.email}</span>
        </div>
        <Link to="/profil" className={ui.menuItem} onClick={() => menu.current?.hidePopover()}>
          <Icon>{nav[1].icon}</Icon>
          Gérer mon profil
        </Link>
        <button type="button" className={ui.menuItem} onClick={() => void leave()}>
          <Icon>{exit}</Icon>
          Se déconnecter
        </button>
      </div>
    </>
  );
}

export function Shell({ account, children }: { account: Account; children: ReactNode }) {
  const [searching, setSearching] = useState(false);
  const close = () => setSearching(false);
  return (
    <div className={ui.shell}>
      <header className={ui.topbar}>
        <div className={searching ? "max-md:hidden" : "max-md:mr-auto"}>
          <Brand label="Compte" />
        </div>

        <Recherche open={searching} close={close} />

        {searching ? (
          <button type="button" className={`${ui.iconBtn} md:hidden`} aria-label="Fermer la recherche" onClick={close}>
            <Icon><path className="stroke-current" d="m5 5 10 10M15 5 5 15" /></Icon>
          </button>
        ) : (
          <button type="button" className={`${ui.iconBtn} md:hidden`} aria-label="Rechercher" onClick={() => setSearching(true)}>
            <Icon><path className="stroke-current" d="M8.8 3.2a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2ZM13 13l4 4" /></Icon>
          </button>
        )}

        <div className={searching ? "max-md:hidden" : undefined}>
          <Compte account={account} />
        </div>
      </header>

      <div className={ui.body}>
        <nav className={ui.side} aria-label="Sections du compte">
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
              {item.label}
            </Link>
          ))}
        </nav>

        <main className={ui.main}>{children}</main>
      </div>

      <nav className={ui.tabs} aria-label="Sections du compte">
        {nav.map((item) => (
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
            {item.to === "/" ? "Accueil" : item.to === "/abonnements" ? "Offres" : item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
