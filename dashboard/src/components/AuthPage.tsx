import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import * as ui from "../ui";
import { AuthFrame } from "./AuthFrame";
import { signIn, signUp, type AuthResult } from "../server/auth";

type Mode = "sign-in" | "sign-up";

const copy = {
  "sign-in": {
    title: "Connexion.",
    lead: "Un seul compte pour Forge, Ujamora, Riizlou et vos abonnements.",
    submit: "Se connecter",
    switchText: "Pas encore de compte ?",
    switchLabel: "Créer un compte",
    switchTo: "/inscription" as const,
  },
  "sign-up": {
    title: "Créer un compte.",
    lead: "Votre adresse e-mail devient votre identifiant sur tous nos produits.",
    submit: "Créer mon compte",
    switchText: "Vous avez déjà un compte ?",
    switchLabel: "Se connecter",
    switchTo: "/connexion" as const,
  },
} satisfies Record<Mode, unknown>;

/** `forgot` : l'envoi d'e-mails est ouvert, un mot de passe perdu peut se remplacer. */
export function AuthPage({ mode, forgot = false }: { mode: Mode; forgot?: boolean }) {
  const text = copy[mode];
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "");

    setBusy(true);
    setResult(null);
    try {
      const answer =
        mode === "sign-up"
          ? await signUp({ data: { email, password, name } })
          : await signIn({ data: { email, password, otp: String(form.get("otp") ?? "") } });
      setResult(answer);
      // Rechargement complet : le cookie de session vient d’être posé, et
      // c’est le serveur qui doit relire le compte avec.
      if (answer.ok) window.location.assign("/");
    } catch (error) {
      setResult({
        ok: false,
        otp: false,
        message: error instanceof Error ? error.message : "Réessayez dans un instant.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title={text.title} lead={text.lead}>
      <form className="grid gap-4" onSubmit={submit}>
        {mode === "sign-up" && (
          <div className={ui.field}>
            <label className={ui.fieldLabel} htmlFor={nameId}>
              Nom affiché
            </label>
            <input
              className={ui.input}
              id={nameId}
              name="name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              placeholder="Christian Nguewo"
            />
          </div>
        )}

        <div className={ui.field}>
          <label className={ui.fieldLabel} htmlFor={emailId}>
            Adresse e-mail
          </label>
          <input
            className={ui.input}
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="vous@exemple.com"
          />
        </div>

        <div className={ui.field}>
          <label className={ui.fieldLabel} htmlFor={passwordId}>
            Mot de passe
          </label>
          <input
            className={ui.input}
            id={passwordId}
            name="password"
            type="password"
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            required
            minLength={10}
          />
          {forgot ? <Link className={`${ui.link} justify-self-start text-[13.5px]`} to="/mot-de-passe-oublie">Mot de passe oublié ?</Link> : null}
          {mode === "sign-up" && (
            <p className={ui.note}>Au moins 10 caractères.</p>
          )}
        </div>

        {result && !result.ok && result.otp ? (
          <label className={ui.field}>
            <span className={ui.fieldLabel}>Code de votre téléphone, ou code de secours</span>
            <input className={ui.input} name="otp" autoComplete="one-time-code" required autoFocus maxLength={20} />
          </label>
        ) : null}

        <button className={`${ui.btn} w-full`} type="submit" disabled={busy}>
          {busy ? "Un instant…" : text.submit}
        </button>
      </form>

      {result && !result.ok && (
        <p className="m-0 text-center text-[13.5px] text-z-danger" role="alert">{result.message}</p>
      )}

      <p className="m-0 text-center text-[14px] text-z-muted">
        {text.switchText}{" "}
        <Link className={ui.link} to={text.switchTo}>
          {text.switchLabel}
        </Link>
      </p>
    </AuthFrame>
  );
}
