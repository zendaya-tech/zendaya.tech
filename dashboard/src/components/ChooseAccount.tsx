import { Link, useRouter } from "@tanstack/react-router";
import { useT } from "../i18n";
import { MAX, type Opened } from "../accounts";
import { signOut, switchTo } from "../server/switch";
import * as ui from "../ui";
import { useAction, Wrong } from "./action";
import { AuthFrame } from "./AuthFrame";
import { landing } from "./AuthPage";
import { announce } from "./device";

export function Face({ of }: { of: Pick<Opened, "avatar" | "initials"> }) {
  return of.avatar ? <img className={ui.avatar} src={of.avatar} alt="" width={36} height={36} /> : <span className={ui.avatar} aria-hidden="true">{of.initials}</span>;
}

/** « Choisissez un compte » : ceux ouverts sur cet appareil. Le même écran que sur la page de l'API (pages.ts). */
export function ChooseAccount({ opened }: { opened: Opened[] }) {
  const t = useT();
  const router = useRouter();
  const { busy, error, run } = useAction();

  const pick = (one: Opened) => run(async () => {
    if (!one.current) {
      await switchTo({ data: { id: one.id } });
      announce();
    }
    window.location.assign(landing());
  });
  const remove = (one: Opened) => run(async () => {
    await signOut({ data: { id: one.id } });
    if (one.current) announce();
    await router.invalidate();
  });

  return (
    <AuthFrame title={t("Choisissez un compte")} lead={t("pour ouvrir votre compte Zendaya")}>
      <ul className="m-0 list-none p-0">
        {opened.map((one) => (
          <li key={one.id} className="flex items-center gap-1 border-b border-z-line">
            <button type="button" disabled={busy} onClick={() => void pick(one)}
              className="flex min-h-[68px] min-w-0 flex-1 cursor-pointer items-center gap-3.5 rounded-[12px] border-0 bg-transparent p-2 text-left text-z-ink transition-colors hover:bg-z-violet/10 disabled:opacity-40">
              <Face of={one} />
              <span className="grid min-w-0">
                <span className={`${ui.truncate} text-[15px]`}>{one.name}</span>
                <span className={`${ui.truncate} text-[13.5px] text-z-muted`}>{one.email}</span>
                {one.current ? <span className="text-[13px] text-z-ok">{t("Ouvert en ce moment")}</span> : null}
              </span>
            </button>
            <button type="button" className={`${ui.btnText} ml-0!`} disabled={busy} aria-label={t("Déconnecter {email} de cet appareil", { email: one.email })} onClick={() => void remove(one)}>{t("Retirer")}</button>
          </li>
        ))}
      </ul>
      <Wrong>{error}</Wrong>
      {opened.length < MAX ? (
        <Link to="/connexion" search={{ autre: true }} className="flex min-h-[60px] items-center gap-3.5 rounded-[12px] p-2 text-[15px] text-z-ink no-underline transition-colors hover:bg-z-violet/10 hover:text-z-ink">
          <span className={ui.avatar} aria-hidden="true">+</span>{t("Utiliser un autre compte")}
        </Link>
      ) : <p className={ui.note}>{t("Cinq comptes au plus par appareil. Retirez-en un pour en ajouter un autre.")}</p>}
    </AuthFrame>
  );
}
