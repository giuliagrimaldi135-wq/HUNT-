// Phone notifications in the browser (Web Push). No app to download:
// Android works from the browser; iPhone only after «Aggiungi alla schermata Home».
export const NOTIFICATION_KINDS = [
  ["applications", "Candidature", "Colloquio domani, sollecito da mandare, ringraziamento dopo il colloquio."],
  ["jobs", "Offerte nuove per te", "Una volta al giorno, le offerte più adatte che non hai ancora visto."],
  ["news", "Fashion News", "Una notizia al giorno, prima quelle delle tue città."],
  ["brands", "Brand da contattare", "Quando un brand apre o cresce in una delle tue città."],
];

export function pushSupport(nav = globalThis.navigator, win = globalThis.window) {
  const ua = String(nav?.userAgent || "");
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && Number(nav?.maxTouchPoints) > 1);
  const standalone = Boolean(win?.matchMedia?.("(display-mode: standalone)")?.matches || nav?.standalone);
  const api = Boolean(nav && "serviceWorker" in nav && win && "PushManager" in win && "Notification" in win);
  const permission = win && "Notification" in win ? win.Notification.permission : "unsupported";
  // On iPhone the push API exists only inside the app added to the Home screen.
  const state = ios && !standalone ? "ios_home" : !api ? "unsupported" : permission === "denied" ? "denied" : "ready";
  return { ios, standalone, api, permission, state };
}

export function base64UrlToBytes(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration("./")) || navigator.serviceWorker.register("./sw.js", { scope: "./" });
}

export async function currentSubscription() {
  if (pushSupport().state !== "ready") return null;
  const reg = await navigator.serviceWorker.getRegistration("./");
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush(supabase) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "Hai bloccato le notifiche: riattivale dalle impostazioni del browser per questo sito." : "Notifiche non autorizzate.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  // The public key is created on the server (the private one never leaves Supabase Vault).
  const { data: publicKey, error: keyError } = await supabase.rpc("hunt_vapid_public_key");
  if (keyError || !publicKey) throw new Error("Le notifiche si stanno ancora attivando sul server: riprova tra qualche minuto.");
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) }));
  const json = sub.toJSON();
  const { error } = await supabase.rpc("hunt_save_push_subscription", { p_endpoint: json.endpoint, p_p256dh: json.keys?.p256dh, p_auth: json.keys?.auth, p_user_agent: navigator.userAgent });
  if (error) throw new Error(error.message);
  return sub;
}

export async function disablePush(supabase, assertCurrent = () => {}) {
  assertCurrent();
  const sub = await currentSubscription();
  assertCurrent();
  if (!sub) return;
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  assertCurrent();
  if (error) throw new Error("Impossibile rimuovere la registrazione delle notifiche: " + error.message);
  const unsubscribed = await sub.unsubscribe();
  if (!unsubscribed) throw new Error("Il dispositivo non ha confermato la disattivazione delle notifiche.");
}

export async function testNotification() {
  const reg = await registration();
  await navigator.serviceWorker.ready;
  return reg.showNotification("HUNT", { body: "Le notifiche funzionano: ti avviserò di colloqui, solleciti, offerte e news.", icon: "icon-192.png", tag: "hunt-test" });
}
