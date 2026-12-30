import { can } from "../access";
import type { Operator, Permission, PermissionInfo } from "../server/admin";
import * as ui from "../ui";

/**
 * Les permissions, rangées par partie de la console. Une permission qui en
 * ouvre une autre la coche avec elle. On ne peut pas toucher à celles que l'on
 * n'a pas soi-même : l'API le refuse aussi.
 */
export function Permissions({ all, value, given = [], operator, onChange }: {
  all: PermissionInfo[]; value: Permission[]; given?: Permission[]; operator: Operator; onChange: (value: Permission[]) => void;
}) {
  const groups = [...new Set(all.map(({ group }) => group))];
  const chosen = new Set(value);
  const already = new Set(given);
  for (const one of all) if (chosen.has(one.id) || already.has(one.id)) for (const other of one.with) already.add(other);
  return (
    <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      {groups.map((group) => (
        <fieldset key={group} className="m-0 grid min-w-0 content-start gap-1 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[13px] font-[600] text-z-ink">{group}</legend>
          {all.filter((one) => one.group === group).map((one) => {
            const included = already.has(one.id);
            const closed = included || !can(operator, one.id);
            return (
              <label key={one.id} className={`-mx-2 flex items-start gap-3 rounded-[14px] px-2 py-2 transition-colors ${closed ? "" : "cursor-pointer hover:bg-z-surface-2"}`}>
                <input type="checkbox" className="mt-0.5 size-[18px] flex-none accent-z-cta" checked={included || chosen.has(one.id)} disabled={closed}
                  onChange={(event) => onChange(event.target.checked ? [...value, one.id] : value.filter((id) => id !== one.id))} />
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2 text-[14px] font-[520] text-z-ink">
                    {one.name}{one.careful ? <span className="rounded-full bg-z-warn/15 px-2 py-0.5 text-[11.5px] text-z-warn">Sensible</span> : null}
                  </span>
                  <span className="text-[12.5px] leading-snug text-z-muted">{included ? "Déjà comprise dans ce qui est choisi" : can(operator, one.id) ? one.about : "Vous n’avez pas cette permission"}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
    </div>
  );
}
