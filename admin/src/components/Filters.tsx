import type { ReactNode } from "react";
import { exportCsv } from "../server/admin";
import * as ui from "../ui";
import { useAction, Wrong } from "./action";

/** Un menu qui filtre la liste dès qu'on choisit. */
export function Choice({ label, value, all, options, onPick }: {
  label: string; value: string | undefined; all: string; options: readonly (readonly [string, string])[]; onPick: (value: string | undefined) => void;
}) {
  return (
    <select className={`${ui.input} min-h-10! px-3 text-[14px]! max-sm:flex-1`} aria-label={label} value={value ?? ""} onChange={(event) => onPick(event.target.value || undefined)}>
      <option value="">{all}</option>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  );
}

export function Search({ value, label, onSearch }: { value: string | undefined; label: string; onSearch: (wanted: string | undefined) => void }) {
  return (
    <form role="search" className="flex min-w-0 flex-1 items-center gap-2 max-sm:basis-full" onSubmit={(event) => {
      event.preventDefault();
      onSearch(String(new FormData(event.currentTarget).get("q") ?? "").trim() || undefined);
    }}>
      <input key={value} name="q" type="search" defaultValue={value} maxLength={100} className={`${ui.input} min-h-10! w-full min-w-0 text-[14px]!`} placeholder={label} aria-label={label} />
      <button className={ui.btnGhost}>Chercher</button>
    </form>
  );
}

/** Le fichier suit les filtres de la page. Son téléchargement laisse une ligne au journal. */
export function Export({ what, filters = {} }: { what: "users" | "payments" | "audit"; filters?: Record<string, string | undefined> }) {
  const { busy, error, run } = useAction();
  async function download() {
    const csv = await run(() => exportCsv({ data: { what, filters } }));
    if (csv === undefined) return;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `zendaya-${{ users: "comptes", payments: "paiements", audit: "journal" }[what]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return <><button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void download()}>Exporter en CSV</button><Wrong>{error}</Wrong></>;
}

export const Bar = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2.5">{children}</div>;
