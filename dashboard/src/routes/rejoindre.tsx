import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAction, Wrong } from "../components/action";
import { AuthFrame } from "../components/AuthFrame";
import { INVITATION } from "../components/AuthPage";
import { useLink } from "../components/useLink";
import { useT } from "../i18n";
import { joinTeam } from "../server/account";
import * as ui from "../ui";

export const Route = createFileRoute("/rejoindre")({
  head: () => ({ meta: [{ title: "Rejoindre · Compte Zendaya" }, { name: "referrer", content: "no-referrer" }] }),
  component: Rejoindre,
});

/** Prendre la place offerte par un abonné. Sans session, l'invitation attend dans l'onglet le temps de se connecter. */
function Rejoindre() {
  const t = useT();
  const link = useLink();
  const [token, setToken] = useState("");
  const [from, setFrom] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (link === undefined) return;
    if (link) sessionStorage.setItem(INVITATION, link);
    setToken(link || (sessionStorage.getItem(INVITATION) ?? ""));
  }, [link]);

  async function join() {
    const answer = await run(() => joinTeam({ data: { token } }));
    if (!answer) return;
    sessionStorage.removeItem(INVITATION);
    setFrom(answer.from);
  }

  return (
    <AuthFrame title={t(from ? "Bienvenue" : "Une place vous attend")}
      lead={from ? t("Vous profitez maintenant de l’abonnement de {name}.", { name: from }) : t("Quelqu’un vous offre une place dans son abonnement Zendaya. Votre compte et vos données restent à vous.")}>
      {link !== undefined && !token && !from ? <p className={ui.note}>{t("Ce lien est incomplet. Demandez-en un autre à la personne qui vous invite.")}</p> : null}
      <Wrong>{error}</Wrong>
      <div className={ui.authActions}>
        {from || (link !== undefined && !token) ? <Link className={ui.btn} to="/">{t("Ouvrir mon compte")}</Link> : (
          <>
            <Link className={ui.btnText} to="/inscription">{t("Créer un compte")}</Link>
            <button type="button" className={ui.btn} disabled={busy || !token} onClick={() => void join()}>{t(busy ? "Un instant…" : "Prendre ma place")}</button>
          </>
        )}
      </div>
    </AuthFrame>
  );
}
