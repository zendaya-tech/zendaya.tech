import { createServerFn } from "@tanstack/react-start";
import { api, moment } from "./session.ts";

/** Les réglages de l'administrateur : qui encaisse, qui envoie les e-mails, et les messages à tous. */

export type Method = "orange" | "mtn" | "carte";
export type PayProvider = {
  id: string; name: string; site: string; methods: Method[]; can_test: boolean; test: boolean; ready: boolean;
  /** Les quatre derniers signes de ce qui est enregistré, ou rien. */
  fields: { id: string; label: string; end: string | null }[];
};
export type Pay = { spare: boolean; notify: string; methods: { id: Method; provider: string | null }[]; providers: PayProvider[] };

export const getPay = createServerFn({ method: "GET" }).handler(() => api<Pay>("/admin/pay"));

export const savePayRoutes = createServerFn({ method: "POST" })
  .validator((input: Record<Method, string | null>) => input)
  .handler(async ({ data }) => {
    await api("/admin/pay", "PUT", data);
  });

export const savePayKeys = createServerFn({ method: "POST" })
  .validator((input: { id: string; keys: Record<string, string>; test: boolean }) => input)
  .handler(async ({ data: { id, ...body } }) => {
    await api(`/admin/pay/providers/${encodeURIComponent(id)}`, "PUT", body);
  });

export const forgetPayKeys = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/pay/providers/${encodeURIComponent(data.id)}`, "DELETE");
  });

export const tryPayKeys = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/pay/providers/${encodeURIComponent(data.id)}/try`, "POST", {});
  });

export type Mail = { open: boolean; server: { host: string; port: number; user: string; from: string } | null };

export const getMail = createServerFn({ method: "GET" }).handler(() => api<Mail>("/admin/mail"));

export const saveMail = createServerFn({ method: "POST" })
  .validator((input: { host: string; port: number; user: string; password: string; from: string }) => input)
  .handler(async ({ data }) => {
    await api("/admin/mail", "PUT", data);
  });

export const forgetMail = createServerFn({ method: "POST" }).handler(async () => {
  await api("/admin/mail", "DELETE");
});

export const tryMail = createServerFn({ method: "POST" }).handler(() => api<{ to: string }>("/admin/mail/try", "POST", {}));

export type Message = { id: number; title: string; text: string; path: string; date: string; read: number };

export const getMessages = createServerFn({ method: "GET" }).handler(async () => {
  const { accounts, messages } = await api<{ accounts: number; messages: (Omit<Message, "date"> & { at: number })[] }>("/admin/notices");
  return { accounts, messages: messages.map(({ at, ...one }): Message => ({ ...one, date: moment(at) })) };
});

export const sendMessage = createServerFn({ method: "POST" })
  .validator((input: { title: string; text: string; path: string }) => input)
  .handler(async ({ data }) => {
    await api("/admin/notices", "POST", data);
  });

export const withdrawMessage = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/notices/${Number(data.id)}`, "DELETE");
  });
