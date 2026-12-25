import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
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
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <AuthFrame title="Mot de passe oublié." lead="Nous vous envoyons un lien pour en choisir un autre.">
      {sent ? (
        <p className={`${ui.note} text-center`} role="status">
          Si un compte existe avec cette adresse, le lien vient de partir. Il est
          valable une heure. Pensez à regarder dans les indésirables.
        </p>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const email = read(event, "email");
            if (await run(async () => (await forgotPassword({ data: { email } }), true))) setSent(true);
          }}
        >
          <Field label="Adresse e-mail" name="email" type="email" autoComplete="email" placeholder="vous@exemple.com" />
          <Wrong>{error}</Wrong>
          <button className={`${ui.btn} w-full`} disabled={busy}>{busy ? "Un instant…" : "Recevoir le lien"}</button>
        </form>
      )}
      <p className="m-0 text-center text-[14px]"><Link className={ui.link} to="/connexion">Retour à la connexion</Link></p>
    </AuthFrame>
  );
}
