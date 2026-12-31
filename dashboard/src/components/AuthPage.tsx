import { CART } from "../cart";
import { PLAN } from "../plan";
import { Link } from "@tanstack/react-router";
import { startAuthentication, WebAuthnError } from "@simplewebauthn/browser";
import { useState, type FormEvent } from "react";
import * as ui from "../ui";
import { useT } from "../i18n";
import { askPasskey, signIn, signInWithPasskey, signUp, type AuthResult } from "../server/auth";
import { Wrong } from "./action";
import { AuthFrame } from "./AuthFrame";
import { announce } from "./device";
import { Field, NewPassword, Secret } from "./form";

/** L'invitation qu'on était en train d'accepter attend dans cet onglet. */
export const INVITATION = "zendaya-invitation";
/** Où aller une fois entré : là où la personne s'était arrêtée. */
export const landing = () =>
  sessionStorage.getItem(INVITATION) ? "/rejoindre" : sessionStorage.getItem(PLAN) ? "/abonnements" : sessionStorage.getItem(CART) ? "/commande" : "/";

type Step = "name" | "email" | "password" | "code";
/** L'ordre de l'inscription, le même que sur la page de l'API (pages.ts). */
const CREATING: Step[] = ["name", "email", "password"];

/** Se connecter ou s'inscrire, une question par écran. `forgot` : un mot de passe perdu peut se remplacer. */
export function AuthPage({ mode, forgot = false, referral = "" }: { mode: "sign-in" | "sign-up"; forgot?: boolean; referral?: string }) {
  const t = useT();
  const creating = mode === "sign-up";
  const [step, setStep] = useState<Step>(creating ? "name" : "email");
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
      if (answer.ok) {
        announce();
        return window.location.assign(landing());
      }
      if (answer.otp && step !== "code") setStep("code");
      else {
        // Une adresse déjà prise se corrige sur son propre écran.
        if (creating && answer.taken) setStep("email");
        setError(answer.message);
      }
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
    if (step === "name") {
      const name = read("name").trim();
      if (!name) return setError("Il manque : votre nom.");
      setError(null);
      setGiven({ ...given, name });
      return setStep("email");
    }
    if (step === "email") {
      setError(null);
      setGiven({ ...given, email: read("email").trim(), password: "" });
      return setStep("password");
    }
    if (step === "password") {
      const next = { ...given, password: read("password") };
      setGiven(next);
      return void attempt(() => (creating ? signUp({ data: { ...next, referral, terms: form.has("terms") } })
        : signIn({ data: { email: next.email, password: next.password, otp: "", remember: false } })));
    }
    void attempt(() => signIn({ data: { email: given.email, password: given.password, otp: read("otp"), remember: form.has("remember") } }));
  }

  const passkey = () => attempt(async () => {
    const optionsJSON = JSON.parse(await askPasskey()) as Parameters<typeof startAuthentication>[0]["optionsJSON"];
    return signInWithPasskey({ data: { answer: JSON.stringify(await startAuthentication({ optionsJSON })) } });
  });

  const back = () => { setStep("email"); setError(null); setGiven({ ...given, password: "" }); };
  const title = step === "code" ? "Validation en deux étapes"
    : creating ? (step === "name" ? "Créez votre compte Zendaya" : step === "email" ? "Votre adresse e-mail" : "Choisissez un mot de passe")
    : step === "email" ? "Connexion" : "Bienvenue";

  return (
    <AuthFrame title={t(title)} lead={(
      <>
        {step === "name" ? t("Votre profil, vos applications et vos abonnements, au même endroit.")
          : step === "email" ? t(creating ? "Elle vous servira à vous connecter." : "pour ouvrir votre compte Zendaya") : (
        <button type="button" className={ui.accountChip} onClick={back} title={t("Changer d'adresse")}>
          <span className="grid size-[30px] flex-none place-items-center rounded-full bg-z-violet/10 text-[13px] font-[600] text-z-violet" aria-hidden="true">
            {given.email.charAt(0).toUpperCase()}
          </span>
          <span className={ui.truncate}>{given.email}</span><span aria-hidden="true">▾</span>
        </button>
        )}
        {creating ? <p className="m-0 mt-3.5 text-[13.5px]">{t("Étape {at} sur {all}", { at: CREATING.indexOf(step) + 1, all: CREATING.length })}</p> : null}
      </>
    )}>
      <form className={ui.authForm} onSubmit={submit} key={step}>
        {step === "name" ? (
          <Field label={t("Votre nom")} name="name" autoComplete="name" maxLength={80} defaultValue={given.name} autoFocus />
        ) : step === "email" ? (
          <Field label={t("Adresse e-mail")} name="email" type="email" autoComplete="username" maxLength={200} defaultValue={given.email} autoFocus />
        ) : step === "password" ? (
          <>
            {/* Pour que le gestionnaire de mots de passe sache de quel compte il s'agit. */}
            <input className="sr-only" name="username" type="email" autoComplete="username" readOnly tabIndex={-1} aria-hidden="true" value={given.email} />
            {creating ? (
              <>
                <NewPassword label={t("Mot de passe")} autoFocus />
                <label className={ui.tick}>
                  <input type="checkbox" name="terms" required />
                  <span>{t("J’accepte les")} <a className={ui.link} href="https://zendaya.tech/cgu" target="_blank" rel="noopener">{t("conditions d’utilisation")}</a> {t("de Zendaya")}</span>
                </label>
              </>
            ) : <Secret label={t("Mot de passe")} name="password" autoComplete="current-password" autoFocus />}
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
          {creating && step === "email" ? (
            <button type="button" className={ui.btnText} onClick={() => { setStep("name"); setError(null); }}>{t("Retour")}</button>
          ) : step === "name" || step === "email" ? (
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
