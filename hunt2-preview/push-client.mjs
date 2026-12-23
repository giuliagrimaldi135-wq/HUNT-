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

export async function currentSubscription({ forCleanup = false } = {}) {
  const support = pushSupport();
  if (forCleanup ? !support.api : support.state !== "ready") return null;
  const reg = await navigator.serviceWorker.getRegistration("./");
  return reg ? reg.pushManager.getSubscription() : null;
}

// A browser subscription alone does not prove that the current account owns it.
export async function subscriptionRegisteredFor(supabase, sub, owner, assertCurrent = () => {}) {
  assertCurrent();
  if (!sub || !owner) return false;
  const { data, error } = await supabase.from("push_subscriptions").select("id")
    .eq("user_id", owner).eq("endpoint", sub.endpoint).maybeSingle();
  assertCurrent();
  if (error) throw new Error("Non è stato possibile verificare l’associazione delle notifiche.");
  return Boolean(data);
}

export async function enablePush(supabase, assertCurrent = () => {}) {
  assertCurrent();
  const permission = await Notification.requestPermission();
  assertCurrent();
  if (permission !== "granted") throw new Error(permission === "denied" ? "Hai bloccato le notifiche: riattivale dalle impostazioni del browser per questo sito." : "Notifiche non autorizzate.");
  const reg = await registration();
  assertCurrent();
  await navigator.serviceWorker.ready;
  assertCurrent();
  const { data: publicKey, error: keyError } = await supabase.rpc("hunt_vapid_public_key");
  assertCurrent();
  if (keyError || !publicKey) throw new Error("Le notifiche si stanno ancora attivando sul server: riprova tra qualche minuto.");
  let sub = await reg.pushManager.getSubscription();
  assertCurrent();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) });
    assertCurrent();
  }
  const json = sub.toJSON();
  const { error } = await supabase.rpc("hunt_save_push_subscription", { p_endpoint: json.endpoint, p_p256dh: json.keys?.p256dh, p_auth: json.keys?.auth, p_user_agent: navigator.userAgent });
  assertCurrent();
  if (error) throw new Error("Non è stato possibile associare questo dispositivo. Riprova.");
  return sub;
}

async function unsubscribeLocally(sub, assertCurrent) {
  assertCurrent();
  const removed = await sub.unsubscribe();
  assertCurrent();
  if (removed) return true;
  const remaining = await currentSubscription({ forCleanup: true });
  assertCurrent();
  return !remaining || remaining.endpoint !== sub.endpoint;
}

export async function disablePush(supabase, assertCurrent = () => {}, owner = null) {
  assertCurrent();
  const sub = await currentSubscription({ forCleanup: true });
  assertCurrent();
  if (!sub) return;
  let request = supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  if (owner) request = request.eq("user_id", owner);
  const { error } = await request;
  assertCurrent();
  if (error) throw new Error("Impossibile rimuovere la registrazione delle notifiche.");
  if (!await unsubscribeLocally(sub, assertCurrent)) throw new Error("Il dispositivo non ha confermato la disattivazione delle notifiche.");
}

// Logout must prioritize stopping delivery even if the API is unavailable.
// Only the departing account's row may be removed; the local endpoint is shared.
export async function disconnectPushOnLogout(supabase, owner, assertCurrent = () => {}) {
  assertCurrent();
  const sub = await currentSubscription({ forCleanup: true });
  assertCurrent();
  if (!sub) return true;
  let disconnected = false;
  try { disconnected = await unsubscribeLocally(sub, assertCurrent); } catch { assertCurrent(); }
  // Clean up the server association independently. A failed cleanup does not
  // re-enable a successfully unsubscribed endpoint.
  let serverRemoved = false;
  try {
    const { error } = await supabase.from("push_subscriptions").delete()
      .eq("endpoint", sub.endpoint).eq("user_id", owner);
    assertCurrent();
    serverRemoved = !error;
  } catch { assertCurrent(); }
  // Supabase reports database errors in the returned {error} object rather
  // than throwing. Do not claim a clean logout if server cleanup failed.
  return disconnected && serverRemoved;
}

export async function testNotification(assertCurrent = () => {}) {
  assertCurrent();
  const reg = await registration();
  assertCurrent();
  await navigator.serviceWorker.ready;
  assertCurrent();
  return reg.showNotification("HUNT", { body: "Le notifiche funzionano: ti avviserò di colloqui, solleciti, offerte e news.", icon: "icon-192.png", tag: "hunt-test" });
}
