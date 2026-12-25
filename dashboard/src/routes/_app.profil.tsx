import * as ui from "../ui";
import { useRef, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { requireAccount, saveAvatar, saveName } from "../server/account";

export const Route = createFileRoute("/_app/profil")({
  component: Profil,
  loader: () => requireAccount(),
});

/** Taille du carré enregistré. Un portrait plus grand n'apporte rien ici. */
const AVATAR_PX = 512;

/**
 * Réduit l'image choisie à un carré de 512 px avant l'envoi.
 *
 * Sans cette étape, une photo de téléphone part telle quelle : plusieurs
 * mégaoctets pour une pastille de 34 px, et le serveur la refuse.
 */
function toSquareDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_PX;
      canvas.height = AVATAR_PX;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Votre navigateur n’a pas pu préparer l’image."));
        return;
      }
      // Recadrage centré : on garde le plus grand carré possible.
      const side = Math.min(image.width, image.height);
      ctx.drawImage(
        image,
        (image.width - side) / 2,
        (image.height - side) / 2,
        side,
        side,
        0,
        0,
        AVATAR_PX,
        AVATAR_PX,
      );
      // L’API n’accepte que PNG et JPEG : on ré-encode en JPEG, quel que
      // soit le format déposé.
      resolve(canvas.toDataURL("image/jpeg", 0.88));
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Ce fichier n’a pas pu être lu comme une image."));
    };

    image.src = url;
  });
}

function Profil() {
  const account = Route.useLoaderData();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<string | null>(account.avatarUrl);
  const [nameState, setNameState] = useState<
    { kind: "idle" } | { kind: "busy" } | { kind: "ok" } | { kind: "demo" } | { kind: "error"; message: string }
  >({ kind: "idle" });
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "ok" } | { kind: "demo" } | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function envoyer(dataUrl: string | null) {
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const result = await saveAvatar({ data: { dataUrl } });
      setPhoto(result.avatarUrl);
      setState(result.saved ? { kind: "ok" } : { kind: "demo" });
      router.invalidate();
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  }

  async function choisir(file: File | undefined) {
    if (!file) return;
    setState({ kind: "idle" });
    try {
      await envoyer(await toSquareDataUrl(file));
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Profil</p>
          <h1 className={ui.pageTitle}>Vos informations.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <h2 className={ui.sectionTitle}>Photo de profil</h2>

        <div className={`${ui.card} grid-flow-col items-center justify-start gap-6`}>
          {photo ? (
            <img className={ui.avatarBig} src={photo} alt="" width={84} height={84} />
          ) : (
            <span className={`${ui.avatarBig} bg-z-surface-2 text-[26px] font-bold text-z-violet`}>
              {account.initials}
            </span>
          )}

          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                className={ui.btnGhost}
                disabled={busy}
                onClick={() => fileInput.current?.click()}
              >
                {photo ? "Changer la photo" : "Ajouter une photo"}
              </button>

              {photo ? (
                <button
                  type="button"
                  className={ui.btnGhost}
                  disabled={busy}
                  onClick={() => void envoyer(null)}
                >
                  Retirer
                </button>
              ) : null}
            </div>

            <p className={ui.note}>
              PNG ou JPEG. L’image est recadrée en carré et réduite à{" "}
              {AVATAR_PX} px avant l’envoi.
            </p>

            {state.kind === "ok" ? (
              <p className="m-0 text-[13.5px] font-[600] text-z-ok">
                Photo enregistrée.
              </p>
            ) : null}
            {state.kind === "demo" ? (
              <p className="m-0 text-[13.5px] font-[600] text-z-warn">
                Aperçu seulement : sans l’API, la photo n’est pas conservée.
              </p>
            ) : null}
            {state.kind === "error" ? (
              <p className="m-0 text-[13.5px] font-[600] text-z-danger">
                {state.message}
              </p>
            ) : null}
          </div>

          <input
            ref={fileInput}
            className="hidden"
            type="file"
            accept="image/png,image/jpeg"
            onChange={(event) => {
              void choisir(event.target.files?.[0]);
              // Permet de re-choisir le même fichier après un retrait.
              event.target.value = "";
            }}
          />
        </div>
      </section>

      <section className={ui.section}>
        <h2 className={ui.sectionTitle}>Identité</h2>
        <form
          className={ui.form}
          onSubmit={async (event) => {
            event.preventDefault();
            const name = String(new FormData(event.currentTarget).get("name") ?? "");
            setNameState({ kind: "busy" });
            try {
              const result = await saveName({ data: { name } });
              setNameState(result.saved ? { kind: "ok" } : { kind: "demo" });
              router.invalidate();
            } catch (error) {
              setNameState({
                kind: "error",
                message: error instanceof Error ? error.message : "Réessayez dans un instant.",
              });
            }
          }}
        >
          <div className={ui.field}>
            <label className={ui.fieldLabel} htmlFor="name">Nom affiché</label>
            <input className={ui.input} id="name" name="name" defaultValue={account.name} />
          </div>

          <div className={ui.field}>
            <label className={ui.fieldLabel} htmlFor="email">Adresse e-mail</label>
            {/* L’API ne sait pas encore changer d’adresse : lecture seule,
                plutôt qu’un champ qui n’enregistrerait rien. */}
            <input
              className={`${ui.input} text-z-soft`}
              id="email"
              name="email"
              type="email"
              defaultValue={account.email}
              readOnly
            />
          </div>

          <p className={ui.note}>
            Cette adresse sert d’identifiant unique sur tous les produits
            Zendaya. En changer n’est pas encore possible : écrivez-nous.
          </p>

          {nameState.kind === "ok" && <p className={ui.note}>Nom enregistré.</p>}
          {nameState.kind === "demo" && (
            <p className="m-0 rounded-[14px] bg-z-warn-bg px-4 py-3 text-[13.5px] text-z-warn">
              Aperçu seulement : sans l’API, ce nom n’est pas conservé.
            </p>
          )}
          {nameState.kind === "error" && (
            <p className="m-0 text-[13.5px] text-z-danger" role="alert">
              {nameState.message}
            </p>
          )}

          <button
            type="submit"
            className={`${ui.btn} justify-self-start`}
            disabled={nameState.kind === "busy"}
          >
            {nameState.kind === "busy" ? "Un instant…" : "Enregistrer"}
          </button>
        </form>
      </section>
    </>
  );
}
