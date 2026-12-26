import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const env = (name: string) => Deno.env.get(name) ?? "";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const body = await req.json().catch(() => ({}));
  let userId: string | undefined;

  const secret = env("HOOK_SECRET");
  if (secret && req.headers.get("x-hook-secret") === secret) {
    // Called by the database: only alerts about matching requests are pushed.
    if (body.record?.kind === "match") userId = body.record.user_id;
    else return reply({ sent: 0 });
  } else {
    // Test button: a logged-in person can alert only their own devices.
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    userId = (await db.auth.getUser(token)).data.user?.id;
    if (!userId || !body.test) return reply({ error: "Not allowed" }, 401);
  }

  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
  const { data, error } = await db.from("push_subscriptions").select("*").eq("user_id", userId);
  console.log("RESULT devices found:", data?.length ?? 0, error ? `database error: ${error.message}` : "");
  let sent = 0;
  for (const s of data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, "", { TTL: 3600, urgency: "high" });
      sent++;
    } catch (e) {
      const { statusCode: code, body: why, message } = e as { statusCode?: number; body?: string; message?: string };
      console.log("RESULT push failed:", code ?? "no status", why || message);
      if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }
  console.log("RESULT sent:", sent);
  return reply({ sent });
});
