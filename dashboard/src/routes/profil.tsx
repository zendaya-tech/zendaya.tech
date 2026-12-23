import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getAccount } from "../server/account";

export const Route = createFileRoute("/profil")({
  component: Profil,
  loader: () => getAccount(),
});

function Profil() {
  const account = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Profil</p>
          <h1 className={ui.pageTitle}>Vos informations.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <form
          className={ui.form}
          onSubmit={(event) => {
            event.preventDefault();
            // branché sur PATCH /me quand l'API existera
          }}
        >
          <div className={ui.field}>
            <label className={ui.fieldLabel} htmlFor="name">Nom affiché</label>
            <input className={ui.input} id="name" name="name" defaultValue={account.name} />
          </div>

          <div className={ui.field}>
            <label className={ui.fieldLabel} htmlFor="email">Adresse e-mail</label>
            <input
              className={ui.input}
              id="email"
              name="email"
              type="email"
              defaultValue={account.email}
            />
          </div>

          <p className={ui.note}>
            Cette adresse sert d’identifiant unique sur tous les produits
            Zendaya. La changer demandera une nouvelle vérification.
          </p>

          <button type="submit" className={`${ui.btn} justify-self-start`}>
            Enregistrer
          </button>
        </form>
      </section>
    </>
  );
}
