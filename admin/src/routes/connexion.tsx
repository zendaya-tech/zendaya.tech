import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Field } from "../components/form";
import logo from "@zendaya/theme/logo.png";
import * as ui from "../ui";
import { signIn } from "../server/admin";

export const Route = createFileRoute("/connexion")({ component: Connexion });

function Connexion() {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<{ otp: boolean; message: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "");
    setBusy(true);
    try {
      const answer = await signIn({ data: { email: get("email"), password: get("password"), otp: get("otp") } });
      // Rechargement complet : la page suivante se charge avec le nouveau cookie.
      if (answer.ok) window.location.assign("/");
      else setWrong(answer);
    } catch {
      setWrong({ otp: false, message: "La console ne répond pas. Réessayez dans un instant." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-z-bg px-4 py-10">
      <section className="grid w-full max-w-[440px] gap-6 rounded-[28px] bg-z-surface p-[clamp(22px,5vw,38px)]">
        <header className="grid justify-items-center gap-2 text-center">
          <img src={logo} alt="" width={52} height={52} />
          <h1 className={ui.pageTitle}>Console Zendaya</h1>
          <p className={ui.note}>Réservée à l’équipe, avec votre compte Zendaya.</p>
        </header>
        <form className="grid gap-4" onSubmit={submit}>
          <Field label="Adresse e-mail" name="email" type="email" autoComplete="username" required />
          <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
          {wrong?.otp ? (
            <Field label="Code de votre téléphone, ou code de secours" name="otp" autoComplete="one-time-code" required autoFocus maxLength={20} />
          ) : null}
          <button className={`${ui.btn} w-full`} disabled={busy}>{busy ? "Un instant…" : "Se connecter"}</button>
        </form>
        {wrong ? <p role="alert" className="m-0 text-center text-[13.5px] text-z-danger">{wrong.message}</p> : null}
      </section>
    </main>
  );
}
