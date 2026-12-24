import { useState } from "react";
import * as ui from "../ui";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { getProviderKeys, saveProviderKey } from "../server/account";

export const Route = createFileRoute("/cles")({
  component: Cles,
  loader: () => getProviderKeys(),
});

function Cles() {
  const keys = Route.useLoaderData();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "ok"; preview: string }
    | { kind: "demo"; preview: string }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  const deepseek = keys.find((key) => key.provider === "deepseek");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await saveProviderKey({
        data: { provider: "deepseek", key: value },
      });
      setValue(""); // la clé ne reste pas dans le champ
      // En démonstration (API absente) rien n'est conservé : le dire, plutôt
      // que d'annoncer un enregistrement qui n'a pas eu lieu.
      setState(
        result.saved
          ? { kind: "ok", preview: result.preview }
          : { kind: "demo", preview: result.preview },
      );
      router.invalidate();
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "Enregistrement impossible.",
      });
    }
  }

  return (
    <>
      <header className={ui.head}>
        <div className="min-w-0">
          <p className={ui.eyebrow}>Clés d’API</p>
          <h1 className={ui.pageTitle}>Vos clés fournisseurs.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <p className={`${ui.note} max-w-[64ch]`}>
          Vous pouvez utiliser votre propre clé DeepSeek. Les appels aux
          modèles passeront alors par votre compte chez le fournisseur, à
          votre tarif et avec vos quotas.
        </p>

        <div className={ui.card}>
          <span className={ui.cardLabel}>DeepSeek</span>
          {deepseek?.preview ? (
            <>
              <strong className={ui.cardValue}>{deepseek.preview}</strong>
              <p className="m-0 text-[13px] text-z-soft">
                Enregistrée{deepseek.updatedAt ? ` le ${deepseek.updatedAt}` : ""}.
                Remplacez-la en saisissant une nouvelle clé.
              </p>
            </>
          ) : (
            <strong className={ui.cardValue}>Aucune clé enregistrée</strong>
          )}
        </div>

        <form className={ui.form} onSubmit={submit}>
          <div className={ui.field}>
            <label className={ui.fieldLabel} htmlFor="deepseek">
              Nouvelle clé DeepSeek
            </label>
            <input
              className={ui.input}
              id="deepseek"
              name="deepseek"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-…"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>

          <p className="m-0 text-[13px] leading-relaxed text-z-soft">
            La clé est envoyée une seule fois et chiffrée côté serveur. Elle
            n’est jamais réaffichée : seul un aperçu masqué vous est montré.
            Si vous la perdez, générez-en une nouvelle chez DeepSeek.
          </p>

          {state.kind === "ok" && (
            <p className="m-0 text-[13.5px] font-semibold text-z-ok">
              Clé enregistrée ({state.preview}).
            </p>
          )}
          {state.kind === "demo" && (
            <p className="m-0 text-[13.5px] font-semibold text-z-warn">
              Clé reçue ({state.preview}) mais non conservée : l’API n’est pas
              encore branchée.
            </p>
          )}
          {state.kind === "error" && (
            <p className="m-0 text-[13.5px] font-semibold text-z-danger">
              {state.message}
            </p>
          )}

          <button
            type="submit"
            className={`${ui.btn} justify-self-start`}
            disabled={value.trim().length === 0}
          >
            Enregistrer la clé
          </button>
        </form>
      </section>
    </>
  );
}
