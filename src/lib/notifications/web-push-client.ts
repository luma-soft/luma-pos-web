import { isInstalledApp } from "@/lib/installed-app";
import { getOrCreateSyncDeviceId } from "@/lib/offline/pos-store";

/**
 * Notifications on this device while the web app is closed (Web Push). The
 * browser hands out a subscription; the backend keeps it as one of the signed-in
 * user's devices, next to the native app's, and public/sw.js shows what arrives.
 */
export type WebPushState =
  | "off"
  | "on"
  /** The person, or the system settings, refused notifications for this app. */
  | "blocked"
  /** iPhone Safari tab: iOS only allows them in the app opened from its icon. */
  | "needs-install"
  | "unsupported"
  /** This server cannot send them (no public https address). */
  | "unavailable";

const DEVICES_ENDPOINT = "/api/mobile/notifications/devices";
/** Present while the person wants notifications on this device. */
const REGISTRATION_KEY = "luma.web-push.v1";
/** Read by the backend, which then leaves this device out of its own changes. */
const DEVICE_COOKIE = "luma_device_id";
const REFRESH_MS = 24 * 60 * 60_000;
const WORKER_WAIT_MS = 10_000;
const SUBSCRIBE_WAIT_MS = 30_000;

type Registration = { userId: string; endpoint: string; locale: string; at: number };

export function readRegistration(raw: string | null): Registration | null {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<Registration> | null;
    return value && typeof value.userId === "string" && typeof value.endpoint === "string"
      && typeof value.locale === "string" && typeof value.at === "number" ? value as Registration : null;
  } catch {
    return null;
  }
}

/** Whether the backend must hear again about this device. */
export function registrationIsStale(saved: Registration, current: Omit<Registration, "at">, now: number) {
  return saved.userId !== current.userId || saved.endpoint !== current.endpoint || saved.locale !== current.locale
    || now - saved.at >= REFRESH_MS || saved.at > now;
}

function savedRegistration() {
  try { return readRegistration(localStorage.getItem(REGISTRATION_KEY)); } catch { return null; }
}

function setDeviceCookie(deviceId: string | null) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${DEVICE_COOKIE}=${deviceId ?? ""}; Path=/; Max-Age=${deviceId ? 365 * 24 * 60 * 60 : 0}; SameSite=Lax${secure}`;
}

export function forgetRegistration() {
  try { localStorage.removeItem(REGISTRATION_KEY); } catch {}
  setDeviceCookie(null);
}

function supported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** What can be told without the server; null when it has to be asked. */
function localState(): WebPushState | null {
  if (!supported()) return "standalone" in navigator && !isInstalledApp() ? "needs-install" : "unsupported";
  return Notification.permission === "denied" ? "blocked" : null;
}

async function callDevices(method: "GET" | "POST" | "DELETE", body?: unknown) {
  const response = await fetch(DEVICES_ENDPOINT, {
    method,
    cache: "no-store",
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json() as { ok?: boolean; data?: { webPushPublicKey?: string | null } };
  if (!response.ok || !payload.ok) throw new Error("web_push_device_failed");
  return payload.data ?? {};
}

/** The first visit installs the worker only after the page has loaded; without one (development) this gives up. */
async function workerRegistration() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<undefined>((resolve) => setTimeout(resolve, WORKER_WAIT_MS)),
  ]);
}

const decodeKey = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

export function sameKey(saved: ArrayBuffer | null | undefined, key: string) {
  if (!saved) return false;
  const current = decodeKey(key);
  const bytes = new Uint8Array(saved);
  return bytes.length === current.length && bytes.every((byte, index) => byte === current[index]);
}

async function register(subscription: PushSubscription, userId: string, locale: string) {
  const { endpoint, keys } = subscription.toJSON();
  const deviceId = getOrCreateSyncDeviceId();
  const at = Date.now();
  await callDevices("POST", {
    deviceId,
    platform: "web",
    token: JSON.stringify({ endpoint, keys }),
    permission: "authorized",
    locale,
    // Later calls win, also over one still on its way.
    bindingGeneration: at,
  });
  localStorage.setItem(REGISTRATION_KEY, JSON.stringify({ userId, endpoint: subscription.endpoint, locale, at } satisfies Registration));
  setDeviceCookie(deviceId);
}

export type WebPushSetup = { state: WebPushState; registration?: ServiceWorkerRegistration; publicKey?: string };

/** Everything `enableWebPush` needs, fetched before the tap. */
export async function prepareWebPush(): Promise<WebPushSetup> {
  const local = localState();
  if (local) return { state: local };
  const registration = await workerRegistration();
  if (!registration) return { state: "unsupported" };
  const { webPushPublicKey } = await callDevices("GET");
  if (!webPushPublicKey) return { state: "unavailable" };
  const subscription = savedRegistration() && await registration.pushManager.getSubscription();
  return { state: subscription ? "on" : "off", registration, publicKey: webPushPublicKey };
}

/** Without an answer from the browser's push service the switch would hang. */
function subscribe(registration: ServiceWorkerRegistration, publicKey: string) {
  return Promise.race([
    registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("web_push_subscribe_timeout")), SUBSCRIBE_WAIT_MS)),
  ]);
}

/**
 * Must be called straight from a tap: Safari shows its permission question only
 * then, so nothing is awaited before it.
 */
export async function enableWebPush(setup: WebPushSetup, userId: string, locale: string): Promise<WebPushState> {
  const { registration, publicKey } = setup;
  if (!registration || !publicKey) return setup.state;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  // One made earlier with another server key has to go first.
  const previous = await registration.pushManager.getSubscription();
  if (previous && !sameKey(previous.options.applicationServerKey, publicKey)) await previous.unsubscribe();
  await register(await subscribe(registration, publicKey), userId, locale);
  return "on";
}

export async function disableWebPush() {
  const deviceId = getOrCreateSyncDeviceId();
  forgetRegistration();
  // Either one alone stops the notifications.
  await Promise.allSettled([
    callDevices("DELETE", { deviceId, bindingGeneration: Date.now() }),
    unsubscribe(),
  ]);
}

async function unsubscribe() {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}

/** Signed out: the next person on this device must not read this one's notifications. */
export async function endWebPushSession() {
  forgetRegistration();
  await unsubscribe().catch(() => {});
}

export async function sendTestWebPush() {
  const response = await fetch(`${DEVICES_ENDPOINT}/test`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ deviceId: getOrCreateSyncDeviceId() }),
  });
  if (!response.ok) throw new Error("web_push_test_failed");
}

/**
 * On opening the app: keeps the backend's copy current (new user, language or
 * subscription; at least daily), and subscribes again when the browser dropped
 * the subscription or the server's key changed.
 */
export async function syncWebPush(userId: string, locale: string) {
  const saved = savedRegistration();
  if (!saved || localState()) return;
  setDeviceCookie(getOrCreateSyncDeviceId());
  const registration = await workerRegistration();
  if (!registration) return;
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !registrationIsStale(saved, { userId, endpoint: subscription.endpoint, locale }, Date.now())) return;

  const { webPushPublicKey } = await callDevices("GET");
  if (!webPushPublicKey) return;
  if (subscription && !sameKey(subscription.options.applicationServerKey, webPushPublicKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await subscribe(registration, webPushPublicKey);
  await register(subscription, userId, locale);
}
