import { API_URL } from "../config";

/** « Votre projet » : envoyé à l'équipe sans quitter la page. Les textes viennent du formulaire, dans la langue de la page. */
const form = document.querySelector<HTMLFormElement>("[data-project]");
const said = form?.querySelector<HTMLElement>("[role=status]");

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector<HTMLButtonElement>("button")!;
  button.disabled = true;
  said!.textContent = "";
  try {
    const body = new URLSearchParams([...new FormData(form)].map(([name, value]) => [name, String(value)]));
    // L'équipe lit le besoin d'un trait : « Un site web pour mon restaurant ».
    const [kind, link] = [body.get("kind"), document.documentElement.lang.startsWith("en") ? "for" : "pour"];
    body.delete("kind");
    body.set("need", `${kind} ${link} ${body.get("need")}`);
    const response = await fetch(`${API_URL}/api/leads`, { method: "POST", body, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error();
    // Le cachet tombe sur le timbre, et la réponse remplace la lettre.
    form.style.minHeight = `${form.offsetHeight}px`; // la page ne saute pas
    form.classList.add("is-sent");
    said!.textContent = form.dataset.sent!.replace("{name}", body.get("name")!.trim());
  } catch {
    said!.textContent = form.dataset.failed!;
  }
  button.disabled = false;
});
