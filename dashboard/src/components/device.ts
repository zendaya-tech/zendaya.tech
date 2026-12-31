import { useEffect } from "react";
import { shareAccount } from "../server/switch";

const SHARED = "zendaya-appareil";
/** Un seul canal par onglet : il ne se répond pas à lui-même. */
let channel: BroadcastChannel | null = null;
const tabs = () => (channel ??= new BroadcastChannel("zendaya-comptes"));

/** Le compte ouvert vient de changer : les autres onglets montraient l'ancien, et agiraient au nom du nouveau. */
export const announce = () => tabs().postMessage("change");

/** Un onglet suit le compte ouvert, et le propose une fois à la page de connexion de Kora et des applications. */
export function useDevice(email: string) {
  useEffect(() => {
    const line = tabs();
    const follow = () => window.location.reload();
    line.addEventListener("message", follow);
    return () => line.removeEventListener("message", follow);
  }, []);
  useEffect(() => {
    if (sessionStorage.getItem(SHARED) === email) return;
    // Sans réponse, rien ne casse : le compte manque seulement à la liste.
    shareAccount()
      .then(({ url, ticket }) => fetch(url, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ ticket }) }))
      // Lue jusqu'au bout, sinon le navigateur garde la requête ouverte.
      .then((answer) => answer.json())
      .then(({ ok }: { ok?: boolean }) => { if (ok) sessionStorage.setItem(SHARED, email); })
      .catch(() => null);
  }, [email]);
}
