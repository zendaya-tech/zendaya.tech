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
    const response = await fetch(`${API_URL}/api/leads`, { method: "POST", body, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error();
    form.reset();
    said!.textContent = form.dataset.sent!;
  } catch {
    said!.textContent = form.dataset.failed!;
  }
  button.disabled = false;
});
