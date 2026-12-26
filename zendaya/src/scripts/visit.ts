import { API_URL } from "../config";

/**
 * Compte la visite, sans cookie ni identifiant : la page, et le site d'où l'on
 * vient. Un navigateur qui demande à ne pas être suivi n'envoie rien.
 */
const refused = navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
const ours = /(^|\.)zendaya\.tech$/;

if (!refused && (import.meta.env.PUBLIC_API_URL || ours.test(location.hostname))) {
  const from = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "";
  // Une page compte une fois, en français comme en anglais.
  const path = location.pathname.replace(/^\/(fr|en)(?=\/|$)/, "").toLowerCase() || "/";
  navigator.sendBeacon(`${API_URL}/api/visits`, new URLSearchParams({ path, source: ours.test(from) || from === location.hostname ? "" : from }));
}
