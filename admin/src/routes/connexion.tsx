import { startAuthentication, WebAuthnError } from "@simplewebauthn/browser";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Wrong } from "../components/action";
import { AuthFrame } from "../components/AuthFrame";
import { Field } from "../components/form";
import { askPasskey, signIn, signInWithPasskey } from "../server/admin";
import * as ui from "../ui";

export const Route = createFileRoute("/connexion")({ component: Connexion });

type Step = "email" | "password" | "code" | "strong";
const TITLES: Record<Step, string> = { email: "Connexion", password: "Bienvenue", code: "Validation en deux étapes", strong: "Protégez d’abord votre compte" };

function Connexion() {
  const [step, setStep] = useState<Step>("email");
  const [given, setGiven] = useState({ email: "", password: "" });
  const [seen, setSeen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function attempt(job: () => ReturnType<typeof signIn>) {
    setBusy(true);
    setError(null);
    try {
      const answer = await job();
      // Rechargement complet : la page suivante se charge avec le nouveau cookie.
      if (answer.ok) return window.location.assign("/");
      if (answer.strong) setStep("strong");
      else if (answer.otp && step !== "code") setStep("code");
      else setError(answer.message);
    } catch (problem) {
      // Fermer la fenêtre de la clé d'accès n'est pas une panne.
      if (problem instanceof WebAuthnError || (problem instanceof Error && problem.name === "NotAllowedError"))
        setError("La clé d’accès n’a pas été utilisée. Le mot de passe marche toujours.");
      else setError("La console ne répond pas. Réessayez dans un instant.");
    }
    setBusy(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "");
    if (step === "email") {
      setError(null);
      setGiven({ email: get("email").trim(), password: "" });
      return setStep("password");
    }
    const next = step === "password" ? { ...given, password: get("password") } : given;
    setGiven(next);
    void attempt(() => signIn({ data: { ...next, otp: step === "code" ? get("otp") : "" } }));
  }

  const passkey = () => attempt(async () => {
    const optionsJSON = JSON.parse(await askPasskey()) as Parameters<typeof startAuthentication>[0]["optionsJSON"];
    return signInWithPasskey({ data: { answer: JSON.stringify(await startAuthentication({ optionsJSON })) } });
  });
  const back = () => { setStep("email"); setError(null); setSeen(false); setGiven({ ...given, password: "" }); };

  return (
    <AuthFrame title={TITLES[step]} lead={step === "email" || !given.email ? "pour ouvrir la console, réservée à l’équipe" : (
      <button type="button" className={ui.accountChip} onClick={back} title="Changer d’adresse">
        <span className="grid size-[30px] flex-none place-items-center rounded-full bg-z-violet/10 text-[13px] font-[600] text-z-violet" aria-hidden="true">
          {given.email.charAt(0).toUpperCase()}
        </span>
        <span className={ui.truncate}>{given.email}</span><span aria-hidden="true">▾</span>
      </button>
    )}>
      {step === "strong" ? (
        <div className={ui.authForm}>
          <p className="m-0 text-[15px] leading-relaxed text-z-ink">
            La console s’ouvre seulement avec la double authentification ou une clé d’accès. Activez l’une des deux dans votre compte, sous Sécurité, puis revenez ici.
          </p>
          <div className={ui.authActions}>
            <button type="button" className={ui.btnText} onClick={back}>Recommencer</button>
            <a className={ui.btn} href="https://dashboard.zendaya.tech/securite">Ouvrir Sécurité</a>
          </div>
        </div>
      ) : (
        <form className={ui.authForm} onSubmit={submit} key={step}>
          {step === "email" ? (
            <Field label="Adresse e-mail" name="email" type="email" autoComplete="username" maxLength={200} defaultValue={given.email} required autoFocus />
          ) : step === "password" ? (
            <>
              {/* Pour que le gestionnaire de mots de passe sache de quel compte il s'agit. */}
              <input className="sr-only" name="username" type="email" autoComplete="username" readOnly tabIndex={-1} aria-hidden="true" value={given.email} />
              <Field label="Mot de passe" name="password" type={seen ? "text" : "password"} autoComplete="current-password" required autoFocus />
              <label className={ui.tick}><input type="checkbox" checked={seen} onChange={(event) => setSeen(event.target.checked)} />Afficher le mot de passe</label>
            </>
          ) : (
            <>
              <p className={ui.note}>Ouvrez votre application d’authentification et entrez le code à six chiffres.</p>
              <Field label="Code" name="otp" autoComplete="one-time-code" maxLength={20} required autoFocus hint="Téléphone perdu : entrez un de vos codes de secours." />
            </>
          )}
          <Wrong>{error}</Wrong>
          {step === "email" ? (
            <button type="button" className={`${ui.btnGhost} self-start`} disabled={busy} onClick={() => void passkey()}>Utiliser une clé d’accès</button>
          ) : null}
          <div className={ui.authActions}><button className={ui.btn} disabled={busy}>{busy ? "Un instant…" : "Suivant"}</button></div>
        </form>
      )}
    </AuthFrame>
  );
}
