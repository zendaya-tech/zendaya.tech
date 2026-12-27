import { API_URL } from "../config";

/**
 * Compte la visite, sans cookie ni identifiant : la page, et le site d'où l'on
 * vient. Un navigateur qui demande à ne pas être suivi n'envoie rien, même s'il télécharge Kora.
 */
const refused = navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
const ours = /(^|\.)zendaya\.tech$/;

if (!refused && (import.meta.env.PUBLIC_API_URL || ours.test(location.hostname))) {
  const from = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "";
  const source = ours.test(from) || from === location.hostname ? "" : from;
  // Une page compte une fois, en français comme en anglais.
  const path = location.pathname.replace(/^\/(fr|en)(?=\/|$)/, "").toLowerCase() || "/";
  navigator.sendBeacon(`${API_URL}/api/visits`, new URLSearchParams({ path, source }));

  // « Télécharger Kora » : la version, le fuseau et la provenance. Le fichier vient de GitHub, même si ceci échoue.
  document.addEventListener("click", ({ target }) => {
    const version = (target as Element).closest<HTMLAnchorElement>("a[download]")?.href.match(/Kora-Installation-([\d.]+)\.exe$/)?.[1];
    if (version) navigator.sendBeacon(`${API_URL}/api/kora/downloads`, new URLSearchParams({ version, source, zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "" }));
  });
}
