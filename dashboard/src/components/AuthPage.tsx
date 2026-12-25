import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import * as ui from "../ui";
import { signIn, signUp, type AuthResult } from "../server/auth";

type Mode = "sign-in" | "sign-up";

const copy = {
  "sign-in": {
    eyebrow: "Compte Zendaya",
    title: "Connexion.",
    lead: "Un seul compte pour Forge, Ujamora, Riizlou et vos abonnements.",
    submit: "Se connecter",
    switchText: "Pas encore de compte ?",
    switchLabel: "Créer un compte",
    switchTo: "/inscription" as const,
  },
  "sign-up": {
    eyebrow: "Compte Zendaya",
    title: "Créer un compte.",
    lead: "Votre adresse e-mail devient votre identifiant sur tous nos produits.",
    submit: "Créer mon compte",
    switchText: "Vous avez déjà un compte ?",
    switchLabel: "Se connecter",
    switchTo: "/connexion" as const,
  },
} satisfies Record<Mode, unknown>;

export function AuthPage({ mode }: { mode: Mode }) {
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
          : await signIn({ data: { email, password } });
      setResult(answer);
      // Rechargement complet : le cookie de session vient d’être posé, et
      // c’est le serveur qui doit relire le compte avec.
      if (answer.ok) window.location.assign("/");
    } catch (error) {
      setResult({
        ok: false,
        reason: "rejected",
        message: error instanceof Error ? error.message : "Réessayez dans un instant.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-z-bg px-5 py-12">
      <div className="grid w-full max-w-[440px] gap-5">
        <a
          href="https://zendaya.tech"
          className="mx-auto flex items-center gap-2.5 text-[15px] font-[500] text-z-muted no-underline hover:text-z-ink"
        >
          <span className={`${ui.brandMark} bg-z-violet`}>Z</span>
          Zendaya Technology
        </a>

        <section className="grid gap-6 rounded-[28px] bg-z-surface p-[clamp(22px,5vw,38px)]">
          <header className="grid gap-1.5 text-center">
            <p className={ui.eyebrow}>{text.eyebrow}</p>
            <h1 className={ui.pageTitle}>{text.title}</h1>
            <p className={ui.note}>{text.lead}</p>
          </header>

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
              {mode === "sign-up" && (
                <p className={ui.note}>Au moins 10 caractères.</p>
              )}
            </div>

            <button className={`${ui.btn} w-full`} type="submit" disabled={busy}>
              {busy ? "Un instant…" : text.submit}
            </button>
          </form>

          {result && !result.ok && (
            <p
              className={
                result.reason === "not-open"
                  ? "m-0 rounded-[16px] bg-z-warn-bg px-4 py-3 text-[13.5px] leading-relaxed text-z-warn"
                  : "m-0 text-center text-[13.5px] text-z-danger"
              }
              role="alert"
            >
              {result.reason === "not-open"
                ? "Les comptes Zendaya ne sont pas encore ouverts : rien n’a été créé. Écrivez-nous en attendant, nous ouvrirons le vôtre à la main."
                : result.message}
            </p>
          )}

          <p className="m-0 text-center text-[14px] text-z-muted">
            {text.switchText}{" "}
            <Link className={ui.link} to={text.switchTo}>
              {text.switchLabel}
            </Link>
          </p>
        </section>

        <p className="m-0 text-center text-[13px] text-z-soft">
          <a className={ui.link} href="https://zendaya.tech">
            Retour au site
          </a>
        </p>
      </div>
    </main>
  );
}
