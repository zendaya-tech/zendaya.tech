import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { whatsapp } from "../access";
import { useAction, Wrong } from "../components/action";
import { Field, lines, Lines, text, Tick } from "../components/form";
import { readPhoto } from "../components/photo";
import { sendFile, sizeOf } from "../components/upload";
import { getStore, movePurchase, removeProduct, saveProduct, type Product, type Purchase, type PurchaseStatus } from "../server/store";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/articles")({
  component: Articles,
  loader: () => getStore(),
});

const francs = (value: number) => `${value.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;

function Editor({ product, close }: { product: Product | null; close: () => void }) {
  const { busy, error, run } = useAction();
  const [photo, setPhoto] = useState("");
  const [digital, setDigital] = useState(Boolean(product?.file));
  const [file, setFile] = useState<File | null>(null);
  /** La part du fichier déjà partie, de 0 à 1. */
  const [sent, setSent] = useState<number | null>(null);
  const shown = photo || product?.photo;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const stock = text(form, "stock");
    const fields = {
      id: product?.id ?? null, photo,
      name: text(form, "name"), name_en: text(form, "name_en"), about: text(form, "about"), about_en: text(form, "about_en"), category: text(form, "category"),
      price: Number(text(form, "price")), options: digital ? [] : lines(form, "options"), stock: digital || stock === "" ? null : Number(stock), hidden: form.has("hidden"),
    };
    const saved = await run(async () => {
      if (digital && !product?.file && !file) throw new Error("Choisissez le fichier à vendre.");
      const id = digital && file ? await sendFile(file, setSent) : undefined;
      await saveProduct({ data: { ...fields, ...(id ? { file: id } : {}) } });
      return true;
    });
    setSent(null);
    if (saved) close();
  }
  async function remove() {
    if (!product || !window.confirm(`Supprimer « ${product.name} » de la boutique ? Ses commandes restent.`)) return;
    if (await run(async () => (await removeProduct({ data: { id: product.id } }), true))) close();
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      {product ? null : (
        <fieldset className="m-0 flex flex-wrap gap-2.5 border-0 p-0">
          <legend className={`${ui.fieldLabel} mb-2 p-0`}>Que vendez-vous ?</legend>
          {[false, true].map((one) => (
            <label key={String(one)} className="flex min-h-11 cursor-pointer items-center rounded-full border border-z-line-strong px-4 text-[14px] font-[520] text-z-ink has-checked:border-z-violet has-checked:bg-z-violet/10 has-focus-visible:outline-2">
              <input type="radio" className="sr-only" name="kind" checked={digital === one} onChange={() => setDigital(one)} />
              {one ? "Un fichier à télécharger" : "Un objet à livrer"}
            </label>
          ))}
        </fieldset>
      )}
      {digital ? (
        <label className={ui.field}>
          <span className={ui.fieldLabel}>{product ? `Nouvelle version du fichier (${product.file?.type}, ${sizeOf(product.file?.size ?? 0)} en vente)` : "Fichier à vendre"}</span>
          <input type="file" className={`${ui.input} py-2`} disabled={busy} accept=".pdf,.zip,.apk,.exe,.msi,.rar,.7z,.epub,.docx,.xlsx,.pptx,.mp4,.mov,.webm,.mkv,.mp3,.m4a,.wav"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          <span className={ui.meta}>
            {product ? "Vide : le fichier ne change pas. Les personnes qui l’ont acheté reçoivent la nouvelle version." : "PDF, ZIP, APK, EXE, vidéo, son, livre… 1 Go au plus. Un pack d’images se met dans un ZIP."}
          </span>
        </label>
      ) : null}
      {sent !== null ? (
        <div className="grid gap-1.5" role="status">
          <progress className="h-2 w-full accent-z-cta" value={sent} max={1} />
          <span className={ui.meta}>Envoi du fichier : {Math.floor(sent * 100)} %. Laissez cette page ouverte.</span>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        {shown ? <img src={shown} alt="" className="size-28 rounded-[14px] bg-z-surface-2 object-cover" /> : null}
        <label className={`${ui.btnGhost} focus-within:outline-2`}>
          {shown ? "Changer la photo" : "Choisir une photo"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void run(async () => setPhoto(await readPhoto(file)));
          }} />
        </label>
        <span className={ui.meta}>Réduite toute seule. En paysage, elle remplit mieux la carte.</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom" name="name" defaultValue={product?.name} required maxLength={80} />
        <Field label="Nom en anglais" name="name_en" defaultValue={product?.name_en} maxLength={80} hint="Vide : le site montre le français." />
        <Field label="Prix, en FCFA" name="price" type="number" min={1} step={1} defaultValue={product?.price} required />
        <Field label="Rayon" name="category" defaultValue={product?.category} maxLength={30} placeholder="Vêtements" />
        {digital ? null : <Field label="En stock" name="stock" type="number" min={0} step={1} defaultValue={product?.stock ?? ""} hint="Vide : le stock n’est pas compté. Zéro : épuisé." />}
      </div>
      <Field label="En une phrase" name="about" defaultValue={product?.about} maxLength={300} />
      <Field label="En une phrase, en anglais" name="about_en" defaultValue={product?.about_en} maxLength={300} />
      {digital ? null : <Lines label="Tailles ou couleurs, une par ligne" name="options" rows={4} defaultValue={product?.options.join("\n")} hint="Vide : rien à choisir." />}
      {product ? <Tick name="hidden" defaultChecked={product.hidden}>Cacher du site</Tick> : null}
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy || !shown}>{product ? "Enregistrer" : "Mettre en vente"}</button>
        <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
        {product ? <button type="button" className={`${ui.btnGhost} ml-auto text-z-danger!`} disabled={busy} onClick={() => void remove()}>Supprimer</button> : null}
      </div>
    </form>
  );
}

const STATES: Record<PurchaseStatus, string> = { nouvelle: "À rappeler", confirmee: "Confirmée", livree: "Livrée", annulee: "Annulée" };

function Order({ one }: { one: Purchase }) {
  const { busy, error, run } = useAction();
  const move = (status: PurchaseStatus, question: string) => window.confirm(question) && void run(() => movePurchase({ data: { id: one.id, status } }));
  const digits = one.contact.replace(/\D/g, "");
  const phone = one.contact.includes("@") || digits.length < 9 ? null : digits.length === 9 ? `237${digits}` : digits;
  return (
    <article className={ui.card}>
      <h3 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
        Commande n° {one.id}
        <span className={one.status === "nouvelle" ? ui.pillWarn : ui.pillOk}>{one.paid ? "Payée en ligne" : STATES[one.status]}</span>
        {one.test ? <span className={ui.pillWarn}>Essai</span> : null}
      </h3>
      <ul className="m-0 grid list-none gap-1 p-0">
        {one.lines.map((line) => (
          <li className={ui.note} key={`${line.name} ${line.option}`}>{line.count} × {line.name}{line.option ? `, ${line.option}` : ""} · {francs(line.price * line.count)}</li>
        ))}
      </ul>
      <p className={`${ui.listTitle} m-0`}>{francs(one.total)}{one.euros === null ? "" : ` · vu à ${(one.euros / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}`}</p>
      <p className={`${ui.note} break-words`}>{[one.name, one.contact, one.place, one.account === null ? "" : `compte n° ${one.account}`].filter(Boolean).join(" · ")}</p>
      {one.note ? <p className={`${ui.note} break-words whitespace-pre-line`}>{one.note}</p> : null}
      <p className={`${ui.meta} m-0`}>{one.date}</p>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        {one.status === "nouvelle" ? <button type="button" className={ui.btn} disabled={busy} onClick={() => move("confirmee", "Confirmer cette commande ? Le stock baisse, et les fichiers achetés s’ouvrent dans le compte de la personne.")}>Confirmer</button> : null}
        {one.status === "confirmee" ? <button type="button" className={ui.btn} disabled={busy} onClick={() => move("livree", "Marquer cette commande comme livrée ?")}>Livrée</button> : null}
        {phone ? <a className={ui.btnGhost} href={whatsapp(phone, `Bonjour ${one.name}, ici Zendaya Technology, pour votre commande n° ${one.id} (${francs(one.total)}).`)} target="_blank" rel="noopener noreferrer">Écrire sur WhatsApp</a> : null}
        {one.status === "nouvelle" || one.status === "confirmee" ? <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => move("annulee", "Annuler cette commande ?")}>Annuler la commande</button> : null}
      </div>
    </article>
  );
}

function Articles() {
  const { products, purchases } = Route.useLoaderData();
  const [editing, setEditing] = useState<number | "+" | null>(null);
  const close = () => setEditing(null);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Boutique Zendaya</p>
          <h1 className={ui.pageTitle}>Les articles et les commandes.</h1>
        </div>
        <button type="button" className={`${ui.btn} max-sm:w-full`} onClick={() => setEditing("+")}>Ajouter un article</button>
      </header>
      <p className={ui.notice}>
        Un panier de fichiers se paie en ligne si un moyen de paiement est ouvert dans Réglages, et s’ouvre tout seul. Pour le reste, vous rappelez la personne, puis vous confirmez.
      </p>
      {editing === "+" ? <Editor product={null} close={close} /> : null}

      <section className={ui.section} aria-labelledby="commandes">
        <h2 className={ui.sectionTitle} id="commandes">Commandes</h2>
        {purchases.length === 0 ? <p className={ui.empty}>Aucune commande pour l’instant.</p> : purchases.map((one) => <Order key={one.id} one={one} />)}
      </section>

      <section className={ui.section} aria-labelledby="articles">
        <h2 className={ui.sectionTitle} id="articles">Articles</h2>
        {products.length === 0 ? <p className={ui.empty}>Aucun article : ajoutez le premier.</p> : products.map((one) => editing === one.id ? <Editor key={one.id} product={one} close={close} /> : (
          <article className={`${ui.card} grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]`} key={one.id}>
            <img src={one.photo} alt="" loading="lazy" className="size-20 rounded-[12px] bg-z-surface-2 object-cover" />
            <span className={ui.listBody}>
              <span className={`${ui.listTitle} flex flex-wrap items-center gap-2`}>
                {one.name}
                {one.hidden ? <span className={ui.pillWarn}>Caché</span> : one.stock === 0 ? <span className={ui.pillWarn}>Épuisé</span> : null}
              </span>
              <span className={ui.listText}>{[francs(one.price), one.category, one.file ? `${one.file.type}, ${sizeOf(one.file.size)}` : "", one.stock === null ? "" : `${one.stock} en stock`, one.options.join(", ")].filter(Boolean).join(" · ")}</span>
            </span>
            <button type="button" className={`${ui.btnGhost} max-sm:col-span-2`} onClick={() => setEditing(one.id)} aria-label={`Modifier ${one.name}`}>Modifier</button>
          </article>
        ))}
      </section>
    </>
  );
}
