import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useT } from "../i18n";
import * as ui from "../ui";
import { useAction, Wrong } from "../components/action";
import { AuthFrame } from "../components/AuthFrame";
import { read, Secret } from "../components/form";
import { useLink } from "../components/useLink";
import { resetPassword } from "../server/auth";

export const Route = createFileRoute("/nouveau-mot-de-passe")({
  head: () => ({ meta: [{ title: "Nouveau mot de passe · Compte Zendaya" }, { name: "referrer", content: "no-referrer" }] }),
  component: Nouveau,
});

function Nouveau() {
  const t = useT();
  const token = useLink();
  const { busy, error, run } = useAction();
  const [done, setDone] = useState(false);
  return (
    <AuthFrame title={t("Nouveau mot de passe")} lead={t("Tous vos appareils seront déconnectés.")}>
      {done ? (
        <>
          <p className={ui.note} role="status">{t("Votre mot de passe est changé.")}</p>
          <div className={ui.authActions}><Link className={ui.btn} to="/connexion">{t("Se connecter")}</Link></div>
        </>
      ) : token === "" ? (
        <>
          <p className={ui.note}>{t("Ce lien est incomplet. Demandez-en un autre.")}</p>
          <div className={ui.authActions}><Link className={ui.btn} to="/mot-de-passe-oublie">{t("Recevoir le lien")}</Link></div>
        </>
      ) : (
        <form
          className={ui.authForm}
          onSubmit={async (event) => {
            event.preventDefault();
            const password = read(event, "password");
            if (await run(async () => (await resetPassword({ data: { token: token ?? "", password } }), true))) setDone(true);
          }}
        >
          <Secret label={t("Nouveau mot de passe")} note={t("Au moins 10 caractères.")} name="password" autoComplete="new-password" minLength={10} autoFocus />
          <Wrong>{error}</Wrong>
          <div className={ui.authActions}><button className={ui.btn} disabled={busy || !token}>{t(busy ? "Un instant…" : "Changer le mot de passe")}</button></div>
        </form>
      )}
    </AuthFrame>
  );
}
