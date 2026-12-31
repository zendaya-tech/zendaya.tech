import { SetMetadata } from "@nestjs/common";

/**
 * Ce que l'équipe peut faire dans la console, partie par partie. La console
 * montre cette liste telle quelle ; les rôles, eux, vivent dans la base.
 * `with` : ce qu'une permission ouvre aussi, sans quoi elle ne servirait à
 * rien. `careful` : à ne donner qu'à une personne de confiance.
 */
type Entry = { name: string; about: string; group: string; with?: readonly string[]; careful?: true };
export const PERMISSIONS = {
  "comptes.voir": { group: "Comptes", name: "Voir les comptes", about: "Nom, e-mail, téléphone, abonnement et appareils" },
  "comptes.deconnecter": { group: "Comptes", name: "Déconnecter un compte", about: "Fermer toutes ses connexions", with: ["comptes.voir"] },
  "comptes.suspendre": { group: "Comptes", name: "Suspendre un compte", about: "Bloquer ou rétablir la connexion", with: ["comptes.voir"], careful: true },
  "comptes.exporter": { group: "Comptes", name: "Exporter les comptes", about: "Télécharger la liste de tout le monde", with: ["comptes.voir"], careful: true },
  "abonnements.gerer": { group: "Argent", name: "Gérer les abonnements", about: "Enregistrer, prolonger ou arrêter", with: ["comptes.voir", "offres.voir"] },
  "paiements.voir": { group: "Argent", name: "Voir les paiements", about: "La liste des paiements et son export" },
  "revendeurs.payer": { group: "Argent", name: "Payer les revendeurs", about: "Leurs commissions et leurs demandes de retrait", careful: true },
  "chiffres.voir": { group: "Argent", name: "Voir les chiffres", about: "Inscriptions, revenus, IA et visites du site" },
  "offres.voir": { group: "Argent", name: "Voir les offres", about: "Les abonnements en vente et leurs prix" },
  "offres.gerer": { group: "Argent", name: "Changer les offres", about: "Créer une offre, changer son prix ou la retirer", with: ["offres.voir"], careful: true },
  "boutique.gerer": { group: "Boutique et Kora", name: "Tenir la boutique", about: "Articles, fichiers vendus et commandes" },
  "revendeurs.verifier": { group: "Boutique et Kora", name: "Vérifier les revendeurs", about: "Voir leurs pièces d’identité, accepter, refuser ou suspendre", careful: true },
  "kora.verifier": { group: "Boutique et Kora", name: "Vérifier les addons", about: "Accepter ou refuser une application de Kora" },
  "kora.voir": { group: "Boutique et Kora", name: "Suivre Kora", about: "Téléchargements et comptes de Kora" },
  "aide.repondre": { group: "Relation", name: "Répondre aux demandes", about: "Demandes d’aide et projets reçus du site" },
  "messages.envoyer": { group: "Relation", name: "Écrire à tous", about: "Envoyer une notification à tous les comptes", careful: true },
  "actualites.gerer": { group: "Relation", name: "Publier les actualités", about: "La bande en haut de zendaya.tech" },
  "journal.voir": { group: "Technique", name: "Lire le journal", about: "Qui a fait quoi dans la console, et son export" },
  "applications.gerer": { group: "Technique", name: "Gérer les applications externes", about: "Celles qui se connectent avec Zendaya", careful: true },
  "ia.gerer": { group: "Technique", name: "Régler l’IA", about: "Le service, ses clés et ses limites", careful: true },
  "reglages.gerer": { group: "Technique", name: "Régler paiements et e-mails", about: "Les clés des services de paiement et d’envoi", careful: true },
  "equipe.gerer": { group: "Technique", name: "Gérer l’équipe", about: "Créer des rôles et les donner, sans dépasser ses propres droits", with: ["comptes.voir"], careful: true },
} as const satisfies Record<string, Entry>;
export type Permission = keyof typeof PERMISSIONS;
export const isPermission = (id: unknown): id is Permission => typeof id === "string" && Object.hasOwn(PERMISSIONS, id);

/** « tout » : l'administrateur. Vide : quelqu'un qui n'est pas de l'équipe. */
export type Rights = "tout" | readonly Permission[];

/** Une permission retirée du code depuis reste sans effet dans la base. */
export function withImplied(given: readonly string[]): Permission[] {
  const known = given.filter(isPermission);
  return [...new Set(known.flatMap((id) => [id, ...((PERMISSIONS[id] as Entry).with ?? [])]))] as Permission[];
}
export const may = (rights: Rights, wanted: Permission) => rights === "tout" || rights.includes(wanted);
/** Les droits demandés tiennent-ils dans les miens ? Personne ne donne ni ne retire plus que ce qu'il a. */
export const within = (mine: Rights, theirs: Rights) => mine === "tout" || (theirs !== "tout" && theirs.every((one) => mine.includes(one)));

export const NEEDS = "zendaya:permission";
/** La permission qu'une route demande ; « equipe » : n'importe quel membre. Sans ce mot, elle reste à l'administrateur. */
export const Needs = (wanted: Permission | "equipe") => SetMetadata(NEEDS, wanted);
