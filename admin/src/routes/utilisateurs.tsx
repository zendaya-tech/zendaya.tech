import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getUsers } from "../server/admin";

const TONE: Record<string, string> = {
  actif: "bg-z-ok/15 text-z-ok",
  "invité": "bg-z-warn/15 text-z-warn",
  suspendu: "bg-z-danger/15 text-z-danger",
};

function badgeTone(status: string): string {
  return TONE[status] ?? "bg-white/10 text-z-muted";
}

export const Route = createFileRoute("/utilisateurs")({
  component: Utilisateurs,
  loader: () => getUsers(),
});

function Utilisateurs() {
  const users = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Comptes</p>
          <h1 className={ui.pageTitle}>Les comptes Zendaya.</h1>
        </div>
      </header>

      <section className={ui.section}>
        {users.length === 0 ? (
          <p className={ui.empty}>Aucun compte.</p>
        ) : (
          <ul className={ui.list}>
            {users.map((user) => (
              <li className={ui.listItem} key={user.id}>
                <span className={ui.listBody}>
                  <strong>{user.name}</strong>
                  <span>{user.email} · créé le {user.createdAt}</span>
                </span>
                <span className={`${ui.badge} ${badgeTone(user.status)}`}>
                  {user.status}
                </span>
                <button type="button" className={ui.btnGhost}>Ouvrir</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
