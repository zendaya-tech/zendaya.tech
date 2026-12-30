import * as ui from "../ui";
import { useT } from "../i18n";

/** Une page d'erreur : ce qui se passe, en mots simples, et une sortie. */
export function ErrorPage({ code, title, text, retry = false }: { code: string; title: string; text: string; retry?: boolean }) {
  const t = useT();
  return (
    <main className="grid min-h-[70vh] place-items-center px-6 py-16 text-center">
      <div className="grid max-w-[46ch] justify-items-center gap-4">
        <p className="m-0 text-[clamp(5rem,20vw,9rem)] leading-none font-[640] tracking-[-0.05em] text-z-violet/25" aria-hidden="true">{code}</p>
        <h1 className={ui.pageTitle}>{t(title)}</h1>
        <p className={ui.note}>{t(text)}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {retry ? <button type="button" className={ui.btn} onClick={() => window.location.reload()}>{t("Réessayer")}</button> : null}
          <a className={retry ? ui.btnGhost : ui.btn} href="/">{t("Revenir à l’accueil")}</a>
        </div>
      </div>
    </main>
  );
}

/** L'API dit pourquoi elle refuse ; le reste est une panne. */
export function Failure({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "";
  if (/n['’]existe (pas|plus)|rien ici/i.test(message)) return <ErrorPage code="404" title="C’est introuvable." text={message} />;
  if (/trop d['’]essais/i.test(message)) return <ErrorPage code="429" title="Doucement." text={message} />;
  return <ErrorPage code="503" title="Compte momentanément injoignable." text="Vos données sont intactes. Le service redémarre peut-être : réessayez dans un instant." retry />;
}
export const Missing = () => <ErrorPage code="404" title="Cette page n’existe pas." text="L’adresse est peut-être mal écrite, ou la page a changé de place." />;
