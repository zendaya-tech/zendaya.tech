import { CamPay, CinetPay, type Method, Stripe, type Till } from "./till.js";

type Field = { id: string; label: string; shape: RegExp };
export type PayProvider = {
  name: string;
  /** Ce qu'il sait encaisser pour nous. */
  methods: readonly Method[];
  fields: readonly Field[];
  /** Où trouver les clés. */
  site: string;
  /** Le compte d'essai se choisit à la main ; `null` : il se lit dans la clé, ou n'existe pas. */
  test: "choix" | ((keys: Record<string, string>) => boolean);
  open(keys: Record<string, string>, test: boolean): Till;
};

const word = /^[\x21-\x7e]{6,400}$/;

/** Les services que la console sait brancher. */
export const PAY_PROVIDERS = {
  campay: {
    name: "CamPay", methods: ["orange", "mtn", "carte"], site: "https://www.campay.net",
    fields: [{ id: "token", label: "Jeton d'accès permanent", shape: word }],
    test: "choix",
    open: ({ token = "" }, test) => new CamPay(token, test),
  },
  stripe: {
    name: "Stripe", methods: ["carte"], site: "https://dashboard.stripe.com/apikeys",
    // Une clé publique (pk_…) ne sait pas encaisser.
    fields: [{ id: "secret", label: "Clé secrète (sk_… ou rk_…)", shape: /^(sk|rk)_(live|test)_[A-Za-z0-9]{10,400}$/ }],
    test: ({ secret = "" }) => secret.includes("_test_"),
    open: ({ secret = "" }) => new Stripe(secret),
  },
  cinetpay: {
    // Sa page de carte exige l'adresse postale de la personne : on ne lui confie que le Mobile Money.
    name: "CinetPay", methods: ["orange", "mtn"], site: "https://app.cinetpay.com",
    fields: [{ id: "key", label: "Clé API (apikey)", shape: word }, { id: "site", label: "Identifiant du site (site_id)", shape: /^\d{3,20}$/ }],
    test: () => false,
    open: ({ key = "", site = "" }) => new CinetPay({ key, site }),
  },
} as const satisfies Record<string, PayProvider>;

export type PayProviderId = keyof typeof PAY_PROVIDERS;
export const isPayProvider = (id: string): id is PayProviderId => Object.hasOwn(PAY_PROVIDERS, id);
export const payProvider = (id: PayProviderId): PayProvider => PAY_PROVIDERS[id];
