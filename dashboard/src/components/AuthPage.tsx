import { Link } from "@tanstack/react-router";
import { startAuthentication, WebAuthnError } from "@simplewebauthn/browser";
import { useState, type FormEvent } from "react";
import * as ui from "../ui";
import { useT } from "../i18n";
import { askPasskey, signIn, signInWithPasskey, signUp, type AuthResult } from "../server/auth";
import { Wrong } from "./action";
import { AuthFrame } from "./AuthFrame";
import { Field, Secret } from "./form";

/** L'invitation qu'on était en train d'accepter attend dans cet onglet. */
export const INVITATION = "zendaya-invitation";

type Step = "email" | "password" | "code";

/** Se connecter ou s'inscrire, une question par écran. `forgot` : un mot de passe perdu peut se remplacer. */
export function AuthPage({ mode, forgot = false, referral = "" }: { mode: "sign-in" | "sign-up"; forgot?: boolean; referral?: string }) {
  const t = useT();
  const creating = mode === "sign-up";
  const [step, setStep] = useState<Step>("email");
  const [given, setGiven] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function attempt(job: () => Promise<AuthResult>) {
    setBusy(true);
    setError(null);
    try {
      const answer = await job();
      // Rechargement complet : le cookie de session vient d'être posé, et
      // c'est le serveur qui doit relire le compte avec.
      if (answer.ok) return window.location.assign(sessionStorage.getItem(INVITATION) ? "/rejoindre" : "/");
      if (answer.otp && step !== "code") setStep("code");
      else setError(answer.message);
    } catch (problem) {
      // Fermer la fenêtre de la clé d'accès n'est pas une panne.
      if (problem instanceof WebAuthnError || (problem instanceof Error && problem.name === "NotAllowedError"))
        setError("La clé d'accès n'a pas été utilisée. Le mot de passe marche toujours.");
      else setError(problem instanceof Error ? problem.message : "Réessayez dans un instant.");
    }
    setBusy(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "");
    if (step === "email") {
      setError(null);
      setGiven({ name: read("name"), email: read("email").trim(), password: "" });
      return setStep("password");
    }
    if (step === "password") {
      const next = { ...given, password: read("password") };
      setGiven(next);
      return void attempt(() => (creating ? signUp({ data: { ...next, referral } })
        : signIn({ data: { email: next.email, password: next.password, otp: "", remember: false } })));
    }
    void attempt(() => signIn({ data: { email: given.email, password: given.password, otp: read("otp"), remember: form.has("remember") } }));
  }

  const passkey = () => attempt(async () => {
    const optionsJSON = JSON.parse(await askPasskey()) as Parameters<typeof startAuthentication>[0]["optionsJSON"];
    return signInWithPasskey({ data: { answer: JSON.stringify(await startAuthentication({ optionsJSON })) } });
  });

  const back = () => { setStep("email"); setError(null); setGiven({ ...given, password: "" }); };
  const title = step === "code" ? "Validation en deux étapes" : creating ? (step === "email" ? "Créez votre compte Zendaya" : "Choisissez un mot de passe")
    : step === "email" ? "Connexion" : "Bienvenue";

  return (
    <AuthFrame title={t(title)} lead={step === "email"
      ? t(creating ? "Votre profil, vos applications et vos abonnements, au même endroit." : "pour ouvrir votre compte Zendaya")
      : (
        <button type="button" className={ui.accountChip} onClick={back} title={t("Changer d'adresse")}>
          <span className="grid size-[30px] flex-none place-items-center rounded-full bg-z-violet/10 text-[13px] font-[600] text-z-violet" aria-hidden="true">
            {given.email.charAt(0).toUpperCase()}
          </span>
          <span className={ui.truncate}>{given.email}</span><span aria-hidden="true">▾</span>
        </button>
      )}>
      <form className={ui.authForm} onSubmit={submit} key={step}>
        {step === "email" ? (
          <>
            {creating ? <Field label={t("Votre nom")} name="name" autoComplete="name" maxLength={80} defaultValue={given.name} autoFocus /> : null}
            <Field label={t("Adresse e-mail")} name="email" type="email" autoComplete="username" maxLength={200} defaultValue={given.email} autoFocus={!creating} />
          </>
        ) : step === "password" ? (
          <>
            {/* Pour que le gestionnaire de mots de passe sache de quel compte il s'agit. */}
            <input className="sr-only" name="username" type="email" autoComplete="username" readOnly tabIndex={-1} aria-hidden="true" value={given.email} />
            <Secret label={t("Mot de passe")} name="password" autoComplete={creating ? "new-password" : "current-password"} minLength={creating ? 10 : undefined} autoFocus
              note={creating ? t("Au moins 10 caractères.") : undefined} />
          </>
        ) : (
          <>
            <p className={ui.note}>{t("Ouvrez votre application d’authentification et entrez le code à six chiffres.")}</p>
            <Field label={t("Code")} name="otp" autoComplete="one-time-code" maxLength={20} autoFocus />
            <p className={ui.note}>{t("Téléphone perdu : entrez un de vos codes de secours.")}</p>
            <label className={ui.tick}><input type="checkbox" name="remember" />{t("Ne plus demander de code ici pendant 30 jours")}</label>
          </>
        )}
        <Wrong>{error}</Wrong>
        {!creating && step === "email" ? (
          <button type="button" className={`${ui.btnGhost} self-start`} disabled={busy} onClick={() => void passkey()}>{t("Utiliser une clé d’accès")}</button>
        ) : null}
        <div className={ui.authActions}>
          {step === "email" ? (
            <Link className={ui.btnText} to={creating ? "/connexion" : "/inscription"}>{t(creating ? "J’ai déjà un compte" : "Créer un compte")}</Link>
          ) : step === "password" && !creating && forgot ? (
            <Link className={ui.btnText} to="/mot-de-passe-oublie">{t("Mot de passe oublié ?")}</Link>
          ) : null}
          <button className={ui.btn} disabled={busy}>{t(busy ? "Un instant…" : creating && step === "password" ? "Créer mon compte" : "Suivant")}</button>
        </div>
      </form>
    </AuthFrame>
  );
}
