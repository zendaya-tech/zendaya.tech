import * as ui from "../ui";
import { useRef, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { changeEmail, getAccount, saveAvatar, saveBio, saveName, verifyEmail, type Account } from "../server/account";
import { getOptions } from "../server/auth";

export const Route = createFileRoute("/_app/profil")({
  component: Profil,
  loader: async () => {
    const [account, { mail }] = await Promise.all([getAccount(), getOptions()]);
    return { account, mail };
  },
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

/** L'adresse du compte : la vérifier, ou en changer. Les deux passent par un lien reçu par e-mail. */
function Email({ account, mail }: { account: Account; mail: boolean }) {
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function verify() {
    if (await run(async () => (await verifyEmail(), true))) setSentTo(account.email);
  }
  async function change(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { email: read(event, "email"), password: read(event, "password") };
    if (!(await run(async () => (await changeEmail({ data }), true)))) return;
    setOpen(false);
    setSentTo(data.email);
  }

  return (
    <section className={ui.section} aria-labelledby="adresse">
      <h2 className={ui.sectionTitle} id="adresse">Adresse e-mail</h2>
      <div className={`${ui.card} gap-5`}>
        <div className={ui.row}>
          <span className={ui.listBody}>
            <span className={`${ui.listTitle} [overflow-wrap:anywhere]`}>{account.email}</span>
            <span className={ui.listText}>Votre identifiant sur tous les produits Zendaya</span>
          </span>
          {account.emailVerified ? <span className={`${ui.pillOk} ${ui.rowState}`}>Vérifiée</span>
            : mail ? <span className={`${ui.pillWarn} ${ui.rowState}`}>Non vérifiée</span> : null}
          {mail ? (
            <button type="button" className={ui.btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? "Annuler" : "Changer"}
            </button>
          ) : null}
        </div>

        {open ? (
          <form className={ui.form} onSubmit={change}>
            <Field label="Nouvelle adresse e-mail" name="email" type="email" autoComplete="email" />
            <Field label="Votre mot de passe" name="password" type="password" autoComplete="current-password" />
            <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>Recevoir le lien</button>
          </form>
        ) : null}

        {sentTo ? (
          <p className={ui.note} role="status">
            Un lien est parti à {sentTo}. Ouvrez-le dans les 24 heures pour confirmer cette adresse.
          </p>
        ) : mail && !account.emailVerified && !open ? (
          <button type="button" className={`${ui.btn} sm:justify-self-start`} disabled={busy} onClick={() => void verify()}>
            Vérifier cette adresse
          </button>
        ) : null}
        {mail ? null : (
          <p className={ui.note}>
            Pour changer d’adresse, écrivez à{" "}
            <a className={ui.link} href="mailto:contact@zendaya.tech">contact@zendaya.tech</a>.
          </p>
        )}
        <Wrong>{error}</Wrong>
      </div>
    </section>
  );
}

function About({ initial }: { initial: string }) {
  const [bio, setBio] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { busy, error, run } = useAction();

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await run(async () => ({ bio: await saveBio({ data: { bio } }) }));
    if (result) {
      setBio(result.bio);
      setSaved(result.bio);
    }
  }

  return (
    <section className={ui.section} aria-labelledby="a-propos">
      <h2 id="a-propos" className={ui.sectionTitle}>À propos de vous</h2>
      <form className={`${ui.card} ${ui.form}`} onSubmit={save}>
        <label htmlFor="bio">Que voulez-vous nous dire à propos de vous ?</label>
        <textarea id="bio" name="bio" className={ui.input} rows={4} maxLength={1000}
          value={bio} onChange={(event) => setBio(event.target.value)} disabled={busy} />
        <p className={ui.note}>{bio.length} / 1 000 caractères</p>
        <button className={`${ui.btn} sm:justify-self-start`} disabled={busy || bio === saved}>Enregistrer</button>
        <Wrong>{error}</Wrong>
      </form>
    </section>
  );
}

function Profil() {
  const { account, mail } = Route.useLoaderData();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<string | null>(account.avatarUrl);
  const [nameState, setNameState] = useState<
    { kind: "idle" } | { kind: "busy" } | { kind: "ok" } | { kind: "error"; message: string }
  >({ kind: "idle" });
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "ok" } | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function envoyer(dataUrl: string | null) {
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const result = await saveAvatar({ data: { dataUrl } });
      setPhoto(result.avatarUrl);
      setState({ kind: "ok" });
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

        <div className={`${ui.card} grid-cols-[auto_minmax(0,1fr)] items-center gap-5 md:gap-6`}>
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
          className={`${ui.card} gap-5`}
          onSubmit={async (event) => {
            event.preventDefault();
            const name = String(new FormData(event.currentTarget).get("name") ?? "");
            setNameState({ kind: "busy" });
            try {
              await saveName({ data: { name } });
              setNameState({ kind: "ok" });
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

          {nameState.kind === "ok" && <p className={ui.note}>Nom enregistré.</p>}
          {nameState.kind === "error" && (
            <p className="m-0 text-[13.5px] text-z-danger" role="alert">
              {nameState.message}
            </p>
          )}

          <button
            type="submit"
            className={`${ui.btn} sm:justify-self-start`}
            disabled={nameState.kind === "busy"}
          >
            {nameState.kind === "busy" ? "Un instant…" : "Enregistrer"}
          </button>
        </form>
      </section>

      <About initial={account.bio} />
      <Email account={account} mail={mail} />
    </>
  );
}
