import { useT } from "../i18n";
import * as ui from "../ui";
import { useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { changeEmail, getAccount, saveAvatar, saveBio, saveName, savePhone, verifyEmail, type Account } from "../server/account";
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
  const t = useT();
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
      <h2 className={ui.sectionTitle} id="adresse">{t("Adresse e-mail")}</h2>
      <div className={`${ui.card} gap-5`}>
        <div className={ui.row}>
          <span className={ui.listBody}>
            <span className={`${ui.listTitle} [overflow-wrap:anywhere]`}>{account.email}</span>
            <span className={ui.listText}>{t("Votre identifiant de connexion")}</span>
          </span>
          {account.emailVerified ? <span className={`${ui.pillOk} ${ui.rowState}`}>{t("Vérifiée")}</span>
            : <span className={`${ui.pillWarn} ${ui.rowState}`}>{t("Non vérifiée")}</span>}
          {mail ? (
            <button type="button" className={ui.btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>
              {t(open ? "Annuler" : "Changer")}
            </button>
          ) : null}
        </div>

        {open ? (
          <form className={ui.form} onSubmit={change}>
            <Field label={t("Nouvelle adresse e-mail")} name="email" type="email" autoComplete="email" />
            <Field label={t("Votre mot de passe")} name="password" type="password" autoComplete="current-password" />
            <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Recevoir le lien")}</button>
          </form>
        ) : null}

        {sentTo ? (
          <p className={ui.note} role="status">
            {t("Un lien est parti à {email}. Ouvrez-le dans les 24 heures pour confirmer cette adresse.", { email: sentTo })}
          </p>
        ) : mail && !account.emailVerified && !open ? (
          <button type="button" className={`${ui.btn} sm:justify-self-start`} disabled={busy} onClick={() => void verify()}>
            {t("Vérifier cette adresse")}
          </button>
        ) : null}
        {mail ? null : (
          <p className={ui.note}>
            {t("Pour changer d’adresse, écrivez à")}{" "}
            <a className={ui.link} href="mailto:contact@zendaya.tech">contact@zendaya.tech</a>.
          </p>
        )}
        <Wrong>{error}</Wrong>
      </div>
    </section>
  );
}

/** Pour être rappelé sur WhatsApp avant une échéance. Facultatif. */
function Phone({ initial }: { initial: string }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  return (
    <section className={ui.section} aria-labelledby="telephone">
      <h2 id="telephone" className={ui.sectionTitle}>{t("Numéro de téléphone")}</h2>
      <form className={`${ui.card} gap-5`} onSubmit={async (event) => {
        event.preventDefault();
        const phone = read(event, "phone");
        setSaved(await run(async () => (await savePhone({ data: { phone } }), true)) ?? false);
      }}>
        <Field label={t(initial ? "Votre numéro WhatsApp" : "Ajoutez votre numéro WhatsApp, pour être prévenu avant une échéance")} name="phone" type="tel" autoComplete="tel" required={false} maxLength={24}
          defaultValue={initial ? `+${initial}` : ""} placeholder="6 72 00 59 34" />
        <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Enregistrer")}</button>
        {saved ? <p className={ui.note} role="status">{t("Numéro enregistré.")}</p> : null}
        <Wrong>{error}</Wrong>
      </form>
    </section>
  );
}

function About({ initial }: { initial: string }) {
  const t = useT();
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
      <h2 id="a-propos" className={ui.sectionTitle}>{t("À propos de vous")}</h2>
      <form className={`${ui.card} ${ui.form}`} onSubmit={save}>
        <label htmlFor="bio">{t("Que voulez-vous nous dire à propos de vous ?")}</label>
        <textarea id="bio" name="bio" className={ui.input} rows={4} maxLength={1000}
          value={bio} onChange={(event) => setBio(event.target.value)} disabled={busy} />
        <p className={ui.note}>{t("{count} / 1 000 caractères", { count: bio.length })}</p>
        <button className={`${ui.btn} sm:justify-self-start`} disabled={busy || bio === saved}>{t("Enregistrer")}</button>
        <Wrong>{error}</Wrong>
      </form>
    </section>
  );
}

function Profil() {
  const t = useT();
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
          <p className={ui.eyebrow}>{t("Profil")}</p>
          <h1 className={ui.pageTitle}>{t("Vos informations.")}</h1>
        </div>
      </header>

      <div className={`${ui.card} ${ui.row}`}>
        <span className={ui.listBody}>
          <span className={ui.listTitle}>{t("Mes achats")}</span>
          <span className={ui.listText}>{t("Vos fichiers à télécharger et vos commandes")}</span>
        </span>
        <Link className={ui.btn} to="/achats">{t("Voir mes achats")}</Link>
      </div>

      <section className={ui.section}>
        <h2 className={ui.sectionTitle}>{t("Photo de profil")}</h2>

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
                {t(photo ? "Changer la photo" : "Ajouter une photo")}
              </button>

              {photo ? (
                <button
                  type="button"
                  className={ui.btnGhost}
                  disabled={busy}
                  onClick={() => void envoyer(null)}
                >
                  {t("Retirer")}
                </button>
              ) : null}
            </div>

            <p className={ui.note}>
              {t("PNG ou JPEG. L’image est recadrée en carré avant l’envoi.")}
            </p>

            {state.kind === "ok" ? (
              <p className="m-0 text-[13.5px] font-[600] text-z-ok">
                {t("Photo enregistrée.")}
              </p>
            ) : null}
            {state.kind === "error" ? (
              <p className="m-0 text-[13.5px] font-[600] text-z-danger">
                {t(state.message)}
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
        <h2 className={ui.sectionTitle}>{t("Identité")}</h2>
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
            <label className={ui.fieldLabel} htmlFor="name">{t("Nom affiché")}</label>
            <input className={ui.input} id="name" name="name" defaultValue={account.name} />
          </div>

          {nameState.kind === "ok" && <p className={ui.note}>{t("Nom enregistré.")}</p>}
          {nameState.kind === "error" && (
            <p className="m-0 text-[13.5px] text-z-danger" role="alert">
              {t(nameState.message)}
            </p>
          )}

          <button
            type="submit"
            className={`${ui.btn} sm:justify-self-start`}
            disabled={nameState.kind === "busy"}
          >
            {t(nameState.kind === "busy" ? "Un instant…" : "Enregistrer")}
          </button>
        </form>
      </section>

      <About initial={account.bio} />
      <Email account={account} mail={mail} />
      <Phone initial={account.phone} />
    </>
  );
}
