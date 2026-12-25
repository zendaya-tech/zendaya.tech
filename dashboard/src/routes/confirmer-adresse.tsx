import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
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
  const token = useLink();
  const { busy, error, run } = useAction();
  const [email, setEmail] = useState<string | null>(null);
  return (
    <AuthFrame
      title={email ? "Adresse confirmée." : "Confirmer mon adresse."}
      lead={email ? `${email} est l’adresse de votre compte.` : "Confirmez que cette adresse e-mail est bien la vôtre."}
    >
      {email ? (
        <Link className={ui.btn} to="/">Ouvrir mon compte</Link>
      ) : token === "" ? (
        <>
          <p className={`${ui.note} text-center`}>Ce lien est incomplet. Demandez-en un autre depuis votre profil.</p>
          <Link className={ui.btn} to="/profil">Ouvrir mon profil</Link>
        </>
      ) : (
        <>
          <Wrong>{error}</Wrong>
          <button
            className={ui.btn}
            disabled={busy || !token}
            onClick={async () => setEmail((await run(() => confirmEmail({ data: { token: token ?? "" } })))?.email ?? null)}
          >
            {busy ? "Un instant…" : "Confirmer"}
          </button>
        </>
      )}
    </AuthFrame>
  );
}
