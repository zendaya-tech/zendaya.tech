import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useT } from "../i18n";
import * as ui from "../ui";
import { useAction, Wrong } from "../components/action";
import { AuthFrame } from "../components/AuthFrame";
import { Field, read } from "../components/form";
import { forgotPassword } from "../server/auth";

export const Route = createFileRoute("/mot-de-passe-oublie")({
  head: () => ({ meta: [{ title: "Mot de passe oublié · Compte Zendaya" }] }),
  component: Oublie,
});

function Oublie() {
  const t = useT();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <AuthFrame title={t("Mot de passe oublié")} lead={t("Nous vous envoyons un lien pour en choisir un autre.")}>
      {sent ? (
        <p className={ui.note} role="status">
          {t("Si un compte existe avec cette adresse, le lien vient de partir. Il est valable une heure. Pensez à regarder dans les indésirables.")}
        </p>
      ) : (
        <form
          className={ui.authForm}
          onSubmit={async (event) => {
            event.preventDefault();
            const email = read(event, "email");
            if (await run(async () => (await forgotPassword({ data: { email } }), true))) setSent(true);
          }}
        >
          <Field label={t("Adresse e-mail")} name="email" type="email" autoComplete="email" autoFocus />
          <Wrong>{error}</Wrong>
          <div className={ui.authActions}>
            <Link className={ui.btnText} to="/connexion">{t("Retour à la connexion")}</Link>
            <button className={ui.btn} disabled={busy}>{t(busy ? "Un instant…" : "Recevoir le lien")}</button>
          </div>
        </form>
      )}
      {sent ? <div className={ui.authActions}><Link className={ui.btn} to="/connexion">{t("Retour à la connexion")}</Link></div> : null}
    </AuthFrame>
  );
}
