/** Le franc CFA est lié à l'euro : 655,957 FCFA pour un euro. Les euros se comptent en centimes. */

/** Un prix d'Afrique en euros, au ,99 du dessus : 2 500 FCFA donnent 3,99 €. Le site fait le même calcul. */
export const euroCents = (francs: number) => (francs === 0 ? 0 : Math.ceil(francs / 655.957) * 100 - 1);
/** Des euros en FCFA, à la dizaine du dessus : 5,99 € donnent 3 930 FCFA. Le site et le dashboard font le même calcul. */
export const francsOf = (cents: number) => Math.ceil((cents * 6.55957) / 10) * 10;

/** Ce qui a vraiment été payé, écrit en français avec des espaces simples. */
export const written = ({ amount, euros }: { amount: number; euros?: number | null }) => (euros == null
  ? `${amount.toLocaleString("fr-FR")} FCFA`
  : `${(euros / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`).replace(/\s/g, " ");
