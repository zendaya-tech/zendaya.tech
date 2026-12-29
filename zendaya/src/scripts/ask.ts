import { API_URL } from "../config";

/** `before` : la conversation déjà tenue, pour que l'IA comprenne la suite. `answer` vide : elle n'a pas répondu, `reason` dit pourquoi si on le sait. */
export async function askZendaya(question: string, before = ""): Promise<{ answer?: string; reason?: string }> {
  const lang = document.documentElement.lang.startsWith("en") ? "en" : "fr";
  try {
    const response = await fetch(`${API_URL}/api/site/ask`, { method: "POST", body: new URLSearchParams({ question, lang, before: before.slice(-3_000) }), signal: AbortSignal.timeout(65_000) });
    const { answer, message } = await response.json() as { answer?: string; message?: string };
    // Les refus de l'API sont en français.
    return answer ? { answer } : lang === "fr" && message ? { reason: message } : {};
  } catch {
    return {};
  }
}
