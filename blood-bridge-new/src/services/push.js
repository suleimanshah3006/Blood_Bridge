import { supabase } from "./supabase.js";

const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

export async function pushIsOn() {
  return pushSupported() && Notification.permission === "granted" && Boolean(await current());
}

export async function turnPushOn() {
  if (!KEY) throw new Error("Phone alerts are not set up yet.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Permission was not given. Alerts still appear inside the app.");
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const sub = (await registration.pushManager.getSubscription())
    ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY) }));
  const { endpoint, keys } = sub.toJSON();
  const { error } = await supabase.rpc("save_push", { push_endpoint: endpoint, push_p256dh: keys.p256dh, push_auth: keys.auth });
  if (error) throw new Error("Could not save this device.");
}

export async function turnPushOff() {
  if (!pushSupported()) return;
  const sub = await current();
  if (!sub) return;
  await supabase.rpc("remove_push", { push_endpoint: sub.endpoint });
  await sub.unsubscribe();
}
