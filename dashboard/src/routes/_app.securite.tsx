import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import {
  changePassword, closeDevice, closeOtherDevices, confirmTwoFactor, deleteAccount, exportAccount, getAccount, getDevices, startTwoFactor, stopTwoFactor,
  type Device,
} from "../server/account";

export const Route = createFileRoute("/_app/securite")({
  component: Securite,
  loader: async () => {
    const [account, devices] = await Promise.all([getAccount(), getDevices()]);
    return { account, devices };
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
        title="Mot de passe"
        text={done ? "Mot de passe changé. Vos autres appareils ont été déconnectés."
          : changed ? `Défini le ${changed}` : "Jamais modifié"}
      >
        <button type="button" className={ui.btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Annuler" : "Changer"}
        </button>
      </Row>
      {open ? (
        <form className={ui.form} onSubmit={submit}>
          <Field label="Mot de passe actuel" name="old" type="password" autoComplete="current-password" />
          <Field label="Nouveau mot de passe, 10 caractères au moins" name="new" type="password" autoComplete="new-password" minLength={10} />
          <Wrong>{error}</Wrong>
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>Changer le mot de passe</button>
        </form>
      ) : null}
    </li>
  );
}

function TwoFactor({ active }: { active: boolean }) {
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
    <li className="grid gap-5 px-5 py-4 md:px-6 md:py-5">
      <Row
        title="Double authentification"
        text="Un code de votre téléphone, en plus du mot de passe"
        state={<span className={`${active ? ui.pillOk : ui.pillWarn} ${ui.rowState}`}>{active ? "Activée" : "Non activée"}</span>}
      >
        {active ? (
          <button type="button" className={ui.btnGhost} aria-expanded={stopping} onClick={() => setStopping(!stopping)}>
            {stopping ? "Annuler" : "Désactiver"}
          </button>
        ) : setup ? (
          <button type="button" className={ui.btnGhost} onClick={() => setSetup(null)}>Annuler</button>
        ) : (
          <button type="button" className={ui.btnGhost} disabled={busy}
            onClick={async () => setSetup((await run(() => startTwoFactor())) ?? null)}>
            Activer
          </button>
        )}
      </Row>

      {setup && !active ? (
        <form className={ui.form} onSubmit={confirm}>
          <p className={ui.note}>
            Scannez ce code avec Google Authenticator, Microsoft Authenticator ou une
            application semblable, puis entrez les six chiffres qu’elle affiche.
          </p>
          <img src={setup.qr} alt="QR code à scanner" width={190} height={190} className="rounded-[14px] bg-white p-2" />
          <p className={ui.note}>
            Sans appareil photo, entrez cette clé :{" "}
            <code className="font-mono text-[13px] break-all text-z-ink">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
          </p>
          <Field label="Code à six chiffres" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>Vérifier et activer</button>
        </form>
      ) : null}

      {recovery ? (
        <div className="grid gap-3 rounded-[20px] bg-z-warn-bg p-5" role="status">
          <strong className="text-[15px] font-[560] text-z-ink">Gardez ces codes de secours</strong>
          <p className={ui.note}>
            Chacun remplace une fois votre téléphone si vous le perdez. Ils ne
            seront plus jamais affichés.
          </p>
          <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 font-mono text-[14px] text-z-ink sm:grid-cols-4">
            {recovery.map((code) => <li key={code}>{code}</li>)}
          </ul>
          <button type="button" className={`${ui.btnGhost} justify-self-start`} onClick={() => setRecovery(null)}>
            Je les ai notés
          </button>
        </div>
      ) : null}

      {stopping && active ? (
        <form className={ui.form} onSubmit={stop}>
          <Field label="Votre mot de passe" name="password" type="password" autoComplete="current-password" />
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>Désactiver</button>
        </form>
      ) : null}
      <Wrong>{error}</Wrong>
    </li>
  );
}

function Devices({ devices }: { devices: Device[] }) {
  const { busy, error, run } = useAction();
  return (
    <>
      <ul className={ui.list}>
        {devices.map((device) => (
          <li className={ui.listItem} key={device.id}>
            <span className={ui.listBody}>
              <span className={`${ui.listTitle} first-letter:uppercase`}>{device.name}</span>
              <span className={ui.listText}>Vu le {device.seen}</span>
            </span>
            {device.current ? (
              <span className={ui.pillOk}>Cet appareil</span>
            ) : (
              <button type="button" className={ui.btnGhost} disabled={busy} aria-label={`Déconnecter ${device.name}`}
                onClick={() => void run(() => closeDevice({ data: { id: device.id } }))}>
                Déconnecter
              </button>
            )}
          </li>
        ))}
      </ul>
      {devices.length > 1 ? (
        <button type="button" className={`${ui.btnGhost} sm:justify-self-start sm:self-start`} disabled={busy}
          onClick={() => window.confirm("Déconnecter tous les autres appareils ?") && void run(() => closeOtherDevices())}>
          Déconnecter tous les autres
        </button>
      ) : null}
      <Wrong>{error}</Wrong>
    </>
  );
}

/** Emporter ses données, ou partir. */
function Data() {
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
    if (!window.confirm("Supprimer définitivement votre compte Zendaya ? Rien ne pourra être récupéré.")) return;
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
            <span className={ui.listTitle}>Télécharger mes données</span>
            <span className={ui.listText}>Compte, appareils, abonnement et paiements, dans un fichier JSON</span>
          </span>
          <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void download()}>Télécharger</button>
        </li>
        <li className="grid gap-5 px-5 py-4 md:px-6 md:py-5">
          <Row title="Supprimer mon compte" text="Efface aussi vos sauvegardes Kora, vos équipes et votre abonnement">
            <button type="button" className={`${ui.btnGhost} text-z-danger hover:text-z-danger`} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? "Annuler" : "Supprimer"}
            </button>
          </Row>
          {open ? (
            <form className={ui.form} onSubmit={remove}>
              <Field label="Votre mot de passe" name="password" type="password" autoComplete="current-password" />
              <button className={`${ui.btn} bg-z-danger hover:bg-z-danger sm:justify-self-start`} disabled={busy}>Supprimer définitivement</button>
            </form>
          ) : null}
        </li>
      </ul>
      <Wrong>{error}</Wrong>
    </>
  );
}

function Securite() {
  const { account, devices } = Route.useLoaderData();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Sécurité</p>
          <h1 className={ui.pageTitle}>Protéger votre compte.</h1>
        </div>
      </header>

      <section className={ui.section} aria-labelledby="facteurs">
        <h2 className={ui.sectionTitle} id="facteurs">Comment vous vous connectez</h2>
        <ul className={ui.list}>
          <Password changed={account.passwordChanged} />
          <TwoFactor active={account.twoFactor} />
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="appareils">
        <h2 className={ui.sectionTitle} id="appareils">Appareils connectés ({devices.length})</h2>
        <Devices devices={devices} />
      </section>

      <section className={ui.section} aria-labelledby="donnees">
        <h2 className={ui.sectionTitle} id="donnees">Vos données</h2>
        <Data />
      </section>
    </>
  );
}
