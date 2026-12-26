import { startRegistration } from "@simplewebauthn/browser";
import { useT } from "../i18n";
import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, read, Secret } from "../components/form";
import {
  addPasskey, changePassword, closeDevice, closeOtherDevices, confirmTwoFactor, deleteAccount, exportAccount, forgetBrowsers, getAccount,
  getBrowsers, getDevices, getPasskeys, removePasskey, startPasskey, startTwoFactor, stopTwoFactor, type Browser, type Device, type Passkey,
} from "../server/account";

export const Route = createFileRoute("/_app/securite")({
  component: Securite,
  loader: async () => {
    const [account, devices, passkeys, browsers] = await Promise.all([getAccount(), getDevices(), getPasskeys(), getBrowsers()]);
    return { account, devices, passkeys, browsers };
  },
});

function Row({ title, text, state, children }: { title: string; text: string; state?: ReactNode; children: ReactNode }) {
  return (
    <div className={ui.row}>
      <span className={ui.listBody}>
        <span className={ui.listTitle}>{title}</span>
        <span className={ui.listText}>{text}</span>
      </span>
      {state}
      {children}
    </div>
  );
}

function Password({ changed }: { changed: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { old: read(event, "old"), new: read(event, "new") };
    const ok = await run(async () => (await changePassword({ data }), true));
    if (ok) {
      setOpen(false);
      setDone(true);
    }
  }

  return (
    <li className="grid gap-5 border-b border-z-line px-5 py-4 md:px-6 md:py-5">
      <Row
        title={t("Mot de passe")}
        text={done ? t("Mot de passe changé. Vos autres appareils ont été déconnectés.")
          : changed ? t("Défini le {date}", { date: changed }) : t("Jamais modifié")}
      >
        <button type="button" className={ui.btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t(open ? "Annuler" : "Changer")}
        </button>
      </Row>
      {open ? (
        <form className={ui.form} onSubmit={submit}>
          <Field label={t("Mot de passe actuel")} name="old" type="password" autoComplete="current-password" />
          <Secret label={t("Nouveau mot de passe")} note={t("Au moins 10 caractères.")} name="new" autoComplete="new-password" minLength={10} />
          <Wrong>{error}</Wrong>
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Changer le mot de passe")}</button>
        </form>
      ) : null}
    </li>
  );
}

function TwoFactor({ active }: { active: boolean }) {
  const t = useT();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [stopping, setStopping] = useState(false);
  const { busy, error, run } = useAction();

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = read(event, "code");
    const answer = await run(() => confirmTwoFactor({ data: { code } }));
    if (!answer) return;
    setSetup(null);
    setRecovery(answer.recovery);
  }

  async function stop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = read(event, "password");
    const ok = await run(async () => (await stopTwoFactor({ data: { password } }), true));
    if (!ok) return;
    setStopping(false);
    setRecovery(null);
  }

  return (
    <li className="grid gap-5 border-b border-z-line px-5 py-4 md:px-6 md:py-5">
      <Row
        title={t("Double authentification")}
        text={t("Un code de votre téléphone, en plus du mot de passe")}
        state={<span className={`${active ? ui.pillOk : ui.pillWarn} ${ui.rowState}`}>{t(active ? "Activée" : "Non activée")}</span>}
      >
        {active ? (
          <button type="button" className={ui.btnGhost} aria-expanded={stopping} onClick={() => setStopping(!stopping)}>
            {t(stopping ? "Annuler" : "Désactiver")}
          </button>
        ) : setup ? (
          <button type="button" className={ui.btnGhost} onClick={() => setSetup(null)}>{t("Annuler")}</button>
        ) : (
          <button type="button" className={ui.btnGhost} disabled={busy}
            onClick={async () => setSetup((await run(() => startTwoFactor())) ?? null)}>
            {t("Activer")}
          </button>
        )}
      </Row>

      {setup && !active ? (
        <form className={ui.form} onSubmit={confirm}>
          <p className={ui.note}>
            {t("Scannez ce code avec Google Authenticator, Microsoft Authenticator ou une application semblable, puis entrez les six chiffres qu’elle affiche.")}
          </p>
          <img src={setup.qr} alt={t("QR code à scanner")} width={190} height={190} className="rounded-[14px] bg-white p-2" />
          <p className={ui.note}>
            {t("Sans appareil photo, entrez cette clé :")}{" "}
            <code className="font-mono text-[13px] break-all text-z-ink">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
          </p>
          <Field label={t("Code à six chiffres")} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Vérifier et activer")}</button>
        </form>
      ) : null}

      {recovery ? (
        <div className="grid gap-3 rounded-[20px] bg-z-warn-bg p-5" role="status">
          <strong className="text-[15px] font-[560] text-z-ink">{t("Gardez ces codes de secours")}</strong>
          <p className={ui.note}>
            {t("Chacun remplace une fois votre téléphone si vous le perdez. Ils ne seront plus jamais affichés.")}
          </p>
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 font-mono text-[14px] text-z-ink sm:grid-cols-4">
            {recovery.map((code) => <li key={code}>{code}</li>)}
          </ul>
          <button type="button" className={`${ui.btnGhost} justify-self-start`} onClick={() => setRecovery(null)}>
            {t("Je les ai notés")}
          </button>
        </div>
      ) : null}

      {stopping && active ? (
        <form className={ui.form} onSubmit={stop}>
          <Field label={t("Votre mot de passe")} name="password" type="password" autoComplete="current-password" />
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Désactiver")}</button>
        </form>
      ) : null}
      <Wrong>{error}</Wrong>
    </li>
  );
}

/** Entrer avec son empreinte, son visage ou le code de son appareil, sans mot de passe. */
function Passkeys({ passkeys }: { passkeys: Passkey[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const [name, password] = [read(event, "name"), read(event, "password")];
    const ok = await run(async () => {
      const optionsJSON = JSON.parse(await startPasskey({ data: { password } })) as Parameters<typeof startRegistration>[0]["optionsJSON"];
      const answer = await startRegistration({ optionsJSON }).catch((problem: unknown) => {
        const known = problem instanceof Error && problem.name === "InvalidStateError";
        throw new Error(known ? "Cette clé est déjà enregistrée." : "L'appareil n'a pas créé de clé. Rien n'a changé.");
      });
      await addPasskey({ data: { name, answer: JSON.stringify(answer) } });
      return true;
    });
    if (ok) setOpen(false);
  }

  return (
    <li className="grid gap-5 px-5 py-4 md:px-6 md:py-5">
      <Row title={t("Clés d’accès")} text={t("Votre empreinte, votre visage ou le code de votre appareil, à la place du mot de passe")}>
        <button type="button" className={ui.btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? "Annuler" : "Ajouter")}</button>
      </Row>
      {open ? (
        <form className={ui.form} onSubmit={add}>
          <Field label={t("Nom de cette clé")} name="name" maxLength={60} placeholder={t("Mon téléphone")} />
          <Field label={t("Votre mot de passe")} name="password" type="password" autoComplete="current-password" />
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Créer la clé")}</button>
        </form>
      ) : null}
      {passkeys.map((key) => (
        <Row key={key.id} title={key.name}
          text={key.used ? t("Utilisée le {date}", { date: key.used }) : t("Ajoutée le {date}", { date: key.since })}>
          <button type="button" className={ui.btnGhost} disabled={busy} aria-label={t("Retirer {name}", { name: key.name })}
            onClick={() => void run(() => removePasskey({ data: { id: key.id } }))}>{t("Retirer")}</button>
        </Row>
      ))}
      <Wrong>{error}</Wrong>
    </li>
  );
}

/** Là où la page de connexion me reconnaît, ou ne demande plus de code. */
function Browsers({ browsers }: { browsers: Browser[] }) {
  const t = useT();
  const { busy, error, run } = useAction();
  if (browsers.length === 0) return <p className={ui.empty}>{t("Aucun navigateur ne se souvient de vous.")}</p>;
  return (
    <>
      <ul className={ui.list}>
        {browsers.map((one) => (
          <li className={ui.listItem} key={`${one.name}${one.since}`}>
            <span className={ui.listBody}>
              <span className={`${ui.listTitle} first-letter:uppercase`}>{one.name}</span>
              <span className={ui.listText}>
                {[one.signedIn ? t("un clic suffit pour entrer") : "", one.trusted ? t("sans code à six chiffres") : ""].filter(Boolean).join(", ")}
                {" · "}{t("depuis le {date}", { date: one.since })}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className={`${ui.btnGhost} sm:self-start`} disabled={busy} onClick={() => void run(() => forgetBrowsers())}>
        {t("Tout oublier")}
      </button>
      <Wrong>{error}</Wrong>
    </>
  );
}

function Devices({ devices }: { devices: Device[] }) {
  const t = useT();
  const { busy, error, run } = useAction();
  return (
    <>
      <ul className={ui.list}>
        {devices.map((device) => (
          <li className={ui.listItem} key={device.id}>
            <span className={ui.listBody}>
              <span className={`${ui.listTitle} first-letter:uppercase`}>{device.name}</span>
              <span className={ui.listText}>{t("Vu le {date}", { date: device.seen })}</span>
            </span>
            {device.current ? (
              <span className={ui.pillOk}>{t("Cet appareil")}</span>
            ) : (
              <button type="button" className={ui.btnGhost} disabled={busy} aria-label={t("Déconnecter {name}", { name: device.name })}
                onClick={() => void run(() => closeDevice({ data: { id: device.id } }))}>
                {t("Déconnecter")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {devices.length > 1 ? (
        <button type="button" className={`${ui.btnGhost} sm:justify-self-start sm:self-start`} disabled={busy}
          onClick={() => window.confirm(t("Déconnecter tous les autres appareils ?")) && void run(() => closeOtherDevices())}>
          {t("Déconnecter tous les autres")}
        </button>
      ) : null}
      <Wrong>{error}</Wrong>
    </>
  );
}

/** Emporter ses données, ou partir. */
function Data() {
  const t = useT();
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);

  async function download() {
    const json = await run(() => exportAccount());
    if (!json) return;
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "compte-zendaya.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = read(event, "password");
    if (!window.confirm(t("Supprimer définitivement votre compte Zendaya ? Rien ne pourra être récupéré."))) return;
    try {
      await deleteAccount({ data: { password } });
    } catch (problem) {
      return void run(() => Promise.reject(problem));
    }
    window.location.assign("/connexion");
  }

  return (
    <>
      <ul className={ui.list}>
        <li className={ui.listItem}>
          <span className={ui.listBody}>
            <span className={ui.listTitle}>{t("Télécharger mes données")}</span>
            <span className={ui.listText}>{t("Tout ce que nous gardons sur vous, dans un fichier JSON")}</span>
          </span>
          <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void download()}>{t("Télécharger")}</button>
        </li>
        <li className="grid gap-5 px-5 py-4 md:px-6 md:py-5">
          <Row title={t("Supprimer mon compte")} text={t("Efface aussi vos sauvegardes Kora, vos équipes et votre abonnement")}>
            <button type="button" className={`${ui.btnGhost} text-z-danger hover:text-z-danger`} aria-expanded={open} onClick={() => setOpen(!open)}>
              {t(open ? "Annuler" : "Supprimer")}
            </button>
          </Row>
          {open ? (
            <form className={ui.form} onSubmit={remove}>
              <Field label={t("Votre mot de passe")} name="password" type="password" autoComplete="current-password" />
              <button className={`${ui.btn} bg-z-danger hover:bg-z-danger sm:justify-self-start`} disabled={busy}>{t("Supprimer définitivement")}</button>
            </form>
          ) : null}
        </li>
      </ul>
      <Wrong>{error}</Wrong>
    </>
  );
}

function Securite() {
  const t = useT();
  const { account, devices, passkeys, browsers } = Route.useLoaderData();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Sécurité")}</p>
          <h1 className={ui.pageTitle}>{t("Protéger votre compte.")}</h1>
        </div>
      </header>

      <section className={ui.section} aria-labelledby="facteurs">
        <h2 className={ui.sectionTitle} id="facteurs">{t("Comment vous vous connectez")}</h2>
        <ul className={ui.list}>
          <Password changed={account.passwordChanged} />
          <TwoFactor active={account.twoFactor} />
          <Passkeys passkeys={passkeys} />
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="appareils">
        <h2 className={ui.sectionTitle} id="appareils">{t("Appareils connectés")} ({devices.length})</h2>
        <Devices devices={devices} />
      </section>

      <section className={ui.section} aria-labelledby="navigateurs">
        <h2 className={ui.sectionTitle} id="navigateurs">{t("Navigateurs de confiance")}</h2>
        <Browsers browsers={browsers} />
      </section>

      <section className={ui.section} aria-labelledby="donnees">
        <h2 className={ui.sectionTitle} id="donnees">{t("Vos données")}</h2>
        <Data />
      </section>
    </>
  );
}
