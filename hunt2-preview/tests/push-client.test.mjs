import test from "node:test";
import assert from "node:assert/strict";
import { pushSupport, base64UrlToBytes, VAPID_PUBLIC_KEY, NOTIFICATION_KINDS } from "../push-client.mjs";

const win = (standalone, perm = "default") => ({ matchMedia: () => ({ matches: standalone }), PushManager: function () {}, Notification: { permission: perm } });
test("iPhone needs the Home screen, Android works in the browser", () => {
  assert.equal(pushSupport({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", serviceWorker: {} }, win(false)).state, "ios_home");
  assert.equal(pushSupport({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", serviceWorker: {} }, win(true)).state, "ready");
  assert.equal(pushSupport({ userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/131", serviceWorker: {} }, win(false)).state, "ready");
  assert.equal(pushSupport({ userAgent: "Android", serviceWorker: {} }, win(false, "denied")).state, "denied");
});
test("VAPID public key decodes to a 65-byte P-256 point; four kinds", () => {
  const b = base64UrlToBytes(VAPID_PUBLIC_KEY);
  assert.equal(b.length, 65);
  assert.equal(b[0], 4);
  assert.deepEqual(NOTIFICATION_KINDS.map((k) => k[0]), ["applications", "jobs", "news", "brands"]);
});
