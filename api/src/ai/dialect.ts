import { Refusal } from "../common/refusal.js";
import type { AiProvider, Dialect } from "./providers.js";

type Json = Record<string, unknown>;
export type Spent = { input: number; cached: number; output: number };

/** Le seul nom de modèle que les gens voient. */
export const PUBLIC_MODEL = "zendaya";
const MAX_OUTPUT = 32_000;

/** Le reste ne passe pas : un outil ou une option payante partirait sur le compte de Zendaya. */
const PASSED: Record<Dialect, string[]> = {
  openai: ["messages", "stream", "tools", "tool_choice", "parallel_tool_calls", "stop", "temperature", "top_p",
    "response_format", "reasoning_effort", "thinking"],
  anthropic: ["messages", "system", "stream", "tools", "tool_choice", "stop_sequences", "temperature", "top_p",
    "thinking", "output_config"],
};

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** Kimi ne connaît pas « medium » : le degré juste au-dessus. */
function effortFor(provider: AiProvider, asked: unknown): unknown {
  if (!provider.efforts || provider.efforts.includes(String(asked))) return asked;
  return asked === "minimal" || asked === "none" ? "low" : asked === "xhigh" ? "max" : "high";
}

const UNSEEN = "[Image : ce modèle ne les voit pas.]";

/** Une image ferait refuser toute la demande : une ligne la remplace, même dans le résultat d'un outil. */
function withoutImages(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutImages);
  if (!isObject(value)) return value;
  if (value.type === "image" || value.type === "image_url") return { type: "text", text: UNSEEN };
  return Array.isArray(value.content) ? { ...value, content: withoutImages(value.content) } : value;
}

/** Ce qui part chez le fournisseur : le modèle est choisi ici, jamais par l'appelant. */
export function outgoing(dialect: Dialect, asked: unknown, provider: AiProvider, model: string): Json {
  if (!isObject(asked) || !Array.isArray(asked.messages) || asked.messages.length === 0)
    throw new Refusal(400, "Il manque : messages.");
  const body: Json = { model };
  for (const name of PASSED[dialect]) if (asked[name] !== undefined) body[name] = asked[name];
  if (provider.models.some(({ id, blind }) => id === model && blind)) body.messages = withoutImages(body.messages);
  body.stream = asked.stream === true;

  const wanted = Number(asked.max_tokens ?? asked.max_completion_tokens);
  body.max_tokens = Number.isInteger(wanted) && wanted > 0 ? Math.min(wanted, MAX_OUTPUT) : MAX_OUTPUT;

  if (Array.isArray(asked.tools)) {
    const tools = asked.tools.filter((tool) => {
      const type = isObject(tool) ? tool.type : null;
      if (dialect === "openai") return type === "function";
      return type === undefined || type === "custom" || (provider.search && String(type).startsWith("web_search_"));
    });
    if (tools.length > 0) body.tools = tools;
    else { delete body.tools; delete body.tool_choice; }
  }
  if (dialect === "openai") {
    if (body.stream) body.stream_options = { include_usage: true };
    if (body.reasoning_effort !== undefined) body.reasoning_effort = effortFor(provider, body.reasoning_effort);
  } else if (isObject(body.output_config) && body.output_config.effort !== undefined) {
    body.output_config = { ...body.output_config, effort: effortFor(provider, body.output_config.effort) };
  }
  return body;
}

const count = (value: unknown) => (typeof value === "number" && value > 0 ? Math.trunc(value) : 0);

/** Suit une réponse : ce qu'elle a coûté, et un seul nom de modèle. */
export class Meter {
  private spent: Spent = { input: 0, cached: 0, output: 0 };
  private written = 0;
  constructor(private readonly dialect: Dialect, private readonly asked: number) {}

  /** Une réponse entière, ou un morceau du flux. */
  see(part: Json): Json {
    const holder = isObject(part.message) ? part.message : part;
    if (typeof holder.model === "string") holder.model = PUBLIC_MODEL;
    if (isObject(holder.usage)) this.read(holder.usage);
    return part;
  }

  /** Une ligne du flux, telle qu'elle repart. */
  line(line: string): string {
    this.written += line.length;
    if (!line.startsWith("data:")) return line;
    try {
      const part: unknown = JSON.parse(line.slice(5));
      return isObject(part) ? `data: ${JSON.stringify(this.see(part))}` : line;
    } catch {
      return line; // « data: [DONE] »
    }
  }

  private read(usage: Json) {
    const most = (name: keyof Spent, value: number) => { this.spent[name] = Math.max(this.spent[name], value); };
    if (this.dialect === "anthropic") {
      most("input", count(usage.input_tokens) + count(usage.cache_creation_input_tokens));
      most("cached", count(usage.cache_read_input_tokens));
      most("output", count(usage.output_tokens));
      return;
    }
    const details = isObject(usage.prompt_tokens_details) ? usage.prompt_tokens_details : {};
    const cached = count(usage.prompt_cache_hit_tokens) || count(details.cached_tokens);
    most("input", Math.max(0, count(usage.prompt_tokens) - cached));
    most("cached", cached);
    most("output", count(usage.completion_tokens));
  }

  /**
   * En jetons ; relire ce qui est en cache coûte dix fois moins. Une réponse
   * coupée n'a pas dit son prix : on l'estime, sinon couper serait gratuit.
   */
  total(cut: boolean): number {
    const { input, cached, output } = this.spent;
    const read = input + cached === 0 ? this.asked / 4 : input + cached / 10;
    const said = cut || output === 0 ? Math.max(output, this.written / 40) : output;
    return Math.ceil(read + said);
  }
}
