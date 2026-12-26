/**
 * Ceux qui font tourner l'IA de Zendaya. Chacun parle deux langues : celle
 * d'OpenAI et celle d'Anthropic. Les adresses sont ici, pas dans la console :
 * une clé ne peut partir que chez son propriétaire.
 */
export type Dialect = "openai" | "anthropic";
export type AiProvider = {
  name: string;
  urls: Record<Dialect, string>;
  /** « blind » : il refuse les images. */
  models: { id: string; name: string; blind?: true }[];
  /** Où créer une clé. */
  keys: string;
  /** Il sait chercher sur le Web lui-même, avec l'outil d'Anthropic. */
  search?: true;
  /** Les seuls degrés d'effort qu'il accepte. */
  efforts?: string[];
};

export const PROVIDERS = {
  deepseek: {
    name: "DeepSeek",
    urls: { openai: "https://api.deepseek.com/chat/completions", anthropic: "https://api.deepseek.com/anthropic/v1/messages" },
    models: [{ id: "deepseek-flash", name: "Flash" }, { id: "deepseek-v4-pro", name: "V4 Pro", blind: true }],
    keys: "https://platform.deepseek.com/api_keys",
    search: true,
  },
  kimi: {
    name: "Kimi",
    urls: { openai: "https://api.moonshot.ai/v1/chat/completions", anthropic: "https://api.moonshot.ai/anthropic/v1/messages" },
    models: [{ id: "kimi-k3.1-pro", name: "K3.1 Pro" }, { id: "kimi-k3", name: "K3" }],
    keys: "https://platform.kimi.ai/console/api-keys",
    efforts: ["low", "high", "max"],
  },
  glm: {
    name: "GLM (Z.ai)",
    urls: { openai: "https://api.z.ai/api/paas/v4/chat/completions", anthropic: "https://api.z.ai/api/anthropic/v1/messages" },
    models: [{ id: "glm-5.4", name: "GLM-5.4" }, { id: "glm-5.3-flash", name: "GLM-5.3 Flash" }],
    keys: "https://z.ai/manage-apikey/apikey-list",
  },
  minimax: {
    name: "MiniMax",
    urls: { openai: "https://api.minimax.io/v1/chat/completions", anthropic: "https://api.minimax.io/anthropic/v1/messages" },
    models: [{ id: "MiniMax-M4", name: "M4" }],
    keys: "https://platform.minimax.io",
  },
} satisfies Record<string, AiProvider>;

export type ProviderId = keyof typeof PROVIDERS;
export const isProvider = (id: string): id is ProviderId => Object.hasOwn(PROVIDERS, id);
export const providerOf = (id: ProviderId): AiProvider => PROVIDERS[id];
