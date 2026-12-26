import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useT } from "../i18n";
import * as ui from "../ui";
import { useAction, Wrong } from "../components/action";
import { AuthFrame } from "../components/AuthFrame";
import { useLink } from "../components/useLink";
import { confirmEmail } from "../server/auth";

export const Route = createFileRoute("/confirmer-adresse")({
  head: () => ({ meta: [{ title: "Confirmer mon adresse · Compte Zendaya" }, { name: "referrer", content: "no-referrer" }] }),
  component: Confirmer,
});

/** Un bouton, et pas une confirmation à l'ouverture : certaines messageries visitent les liens toutes seules. */
function Confirmer() {
  const t = useT();
  const token = useLink();
  const { busy, error, run } = useAction();
  const [email, setEmail] = useState<string | null>(null);
  return (
    <AuthFrame
      title={t(email ? "Adresse confirmée" : "Confirmez votre adresse")}
      lead={email ? t("{email} est l’adresse de votre compte.", { email }) : t("Confirmez que cette adresse e-mail est bien la vôtre.")}
    >
      {email ? (
        <div className={ui.authActions}><Link className={ui.btn} to="/">{t("Ouvrir mon compte")}</Link></div>
      ) : token === "" ? (
        <>
          <p className={ui.note}>{t("Ce lien est incomplet. Demandez-en un autre depuis votre profil.")}</p>
          <div className={ui.authActions}><Link className={ui.btn} to="/profil">{t("Ouvrir mon profil")}</Link></div>
        </>
      ) : (
        <>
          <Wrong>{error}</Wrong>
          <div className={ui.authActions}><button
            className={ui.btn}
            disabled={busy || !token}
            onClick={async () => setEmail((await run(() => confirmEmail({ data: { token: token ?? "" } })))?.email ?? null)}
          >
            {t(busy ? "Un instant…" : "Confirmer")}
          </button></div>
        </>
      )}
    </AuthFrame>
  );
}
