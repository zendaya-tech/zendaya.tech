// Fait tourner l'addon.js d'une application dans un cadre d'une autre
// origine : il n'atteint ni le compte, ni la page, ni le réseau.

const FRAME = `<script>addEventListener("message", (first) => {
  const worker = new Worker(URL.createObjectURL(new Blob([first.data], { type: "text/javascript" })));
  worker.onmessage = (event) => parent.postMessage(event.data, "*");
  worker.onerror = (event) => parent.postMessage({ stopped: event.message || "erreur" }, "*");
  addEventListener("message", (event) => worker.postMessage(event.data));
}, { once: true });</script>`;
const RULES = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:">`;

export async function start(source, hear) {
  const prelude = await (await fetch("kora.js")).text();
  const code = `"use strict";
const __post = postMessage.bind(globalThis);
const __kora = (${prelude.trim().replace(/;$/, "")})(
  (id, method, args) => { __post({ id, method, args: JSON.parse(args) }); return true; },
  (id, ms) => { __later(() => __kora.fire(id), ms); },
  (text) => __post({ log: text }));
addEventListener("message", ({ data }) => {
  if (data.event) __kora.event(data.event, data.value);
  else __kora.answer(data.id, data.value === undefined ? null : data.value, data.error ?? null);
});
__kora.watch((async () => {
${source}
})());`;
  // Le vrai setTimeout, avant que le prélude ne mette le sien.
  const whole = `const __later = setTimeout.bind(globalThis);\n${code}`;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.hidden = true;
  frame.srcdoc = RULES + FRAME;
  const heard = (event) => { if (event.source === frame.contentWindow) hear(event.data); };
  addEventListener("message", heard);
  const ready = new Promise((done) => { frame.onload = done; });
  document.body.append(frame);
  await ready;
  frame.contentWindow.postMessage(whole, "*");
  const send = (value) => frame.contentWindow?.postMessage(value, "*");
  return {
    answer: (id, value, error) => send({ id, value, error }),
    event: (event, value) => send({ event, value }),
    stop: () => { removeEventListener("message", heard); frame.remove(); },
  };
}
