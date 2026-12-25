import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import * as ui from "../ui";
import { useAction, Wrong } from "../components/action";
import { AuthFrame } from "../components/AuthFrame";
import { Field, read } from "../components/form";
import { useLink } from "../components/useLink";
import { resetPassword } from "../server/auth";

export const Route = createFileRoute("/nouveau-mot-de-passe")({
  head: () => ({ meta: [{ title: "Nouveau mot de passe · Compte Zendaya" }, { name: "referrer", content: "no-referrer" }] }),
  component: Nouveau,
});

function Nouveau() {
  const token = useLink();
  const { busy, error, run } = useAction();
  const [done, setDone] = useState(false);
  return (
    <AuthFrame title="Nouveau mot de passe." lead="Tous vos appareils seront déconnectés.">
      {done ? (
        <>
          <p className={`${ui.note} text-center`} role="status">Votre mot de passe est changé.</p>
          <Link className={ui.btn} to="/connexion">Se connecter</Link>
        </>
      ) : token === "" ? (
        <>
          <p className={`${ui.note} text-center`}>Ce lien est incomplet. Demandez-en un autre.</p>
          <Link className={ui.btn} to="/mot-de-passe-oublie">Recevoir un lien</Link>
        </>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const password = read(event, "password");
            if (await run(async () => (await resetPassword({ data: { token: token ?? "", password } }), true))) setDone(true);
          }}
        >
          <Field label="Nouveau mot de passe, 10 caractères au moins" name="password" type="password" autoComplete="new-password" minLength={10} />
          <Wrong>{error}</Wrong>
          <button className={`${ui.btn} w-full`} disabled={busy || !token}>{busy ? "Un instant…" : "Changer le mot de passe"}</button>
        </form>
      )}
    </AuthFrame>
  );
}
