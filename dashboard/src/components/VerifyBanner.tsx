import { useState } from "react";
import { useT } from "../i18n";
import { verifyEmail } from "../server/account";
import * as ui from "../ui";
import { useAction, Wrong } from "./action";

/** En haut de chaque page, tant que l'adresse n'est pas vérifiée. */
export function VerifyBanner({ email, mail }: { email: string; mail: boolean }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-z-warn-bg px-4 py-3 text-[14px] text-z-ink md:px-6" role="status">
      <span className="grid size-6 flex-none place-items-center rounded-full bg-z-warn text-[14px] font-[700] text-white" aria-hidden="true">!</span>
      <span className="min-w-0 flex-1 basis-[240px] [overflow-wrap:anywhere]">
        {sent ? t("Un lien est parti à {email}. Ouvrez-le dans les 24 heures pour confirmer cette adresse.", { email })
          : <><strong className="font-[600]">{t("Votre e-mail n’a pas été vérifié.")}</strong>{" "}{t(mail ? "Vérifiez-le pour ne jamais perdre l’accès à votre compte." : "L’envoi du lien de vérification ouvre bientôt.")}</>}
      </span>
      {mail && !sent ? (
        <button type="button" className={ui.btn} disabled={busy}
          onClick={async () => setSent(await run(async () => (await verifyEmail(), true)) ?? false)}>{t("Vérifier mon e-mail")}</button>
      ) : null}
      <Wrong>{error}</Wrong>
    </div>
  );
}
