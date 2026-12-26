import { createClient } from "npm:@supabase/supabase-js@2";
import { XMLParser } from "npm:fast-xml-parser@4.5.0";

const env = (name: string) => Deno.env.get(name) ?? "";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Only https addresses on the approved website are opened, including after a redirect.
const onSite = (address: string, domain: string) => {
  try {
    const u = new URL(address);
    return u.protocol === "https:" && !u.port && (u.hostname === domain || u.hostname.endsWith("." + domain));
  } catch { return false; }
};
async function download(address: string, domain: string) {
  for (let hop = 0; hop < 4; hop++) {
    if (!onSite(address, domain)) throw new Error("The feed is not on the approved website");
    const res = await fetch(address, { redirect: "manual", signal: AbortSignal.timeout(10000) });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { address = new URL(next, address).href; continue; }
    if (!res.ok) throw new Error(`The feed answered ${res.status}`);
    const reader = res.body!.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.length;
      if (size > 2_000_000) throw new Error("The feed is too large");
      parts.push(part.value);
    }
    return await new Blob(parts).text();
  }
  throw new Error("Too many redirects");
}

const text = (v: any): string => String(v?.["#text"] ?? v ?? "").replace(/<[^>]*>/g, "")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).trim();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const user = (await db.auth.getUser(token)).data.user;
  const role = user ? (await db.from("profiles").select("role").eq("id", user.id).single()).data?.role : null;
  const secret = env("HOOK_SECRET");
  const timer = Boolean(secret) && req.headers.get("x-hook-secret") === secret;  // the hourly schedule
  if (!timer && role !== "admin") return reply({ error: "Admin only" }, 401);

  const run = async (name: string, auto: boolean) => {
    const { data: s } = await db.from("news_sources").select("*").eq("name", name).single();
    if (!s?.feed_url) throw new Error("This source has no feed link");
    const xml = new XMLParser({ ignoreAttributes: false, parseTagValue: false }).parse(await download(s.feed_url, s.domain));
    const items = [xml.rss?.channel?.item ?? xml.feed?.entry ?? xml["rdf:RDF"]?.item ?? []].flat().slice(0, 15);
    let added = 0;
    for (const item of items) {
      const links = [item.link].flat();
      const link = text(links.find((l: any) => l?.["@_rel"] === "alternate")?.["@_href"] ?? links[0]?.["@_href"] ?? links[0]);
      const title = text(item.title).slice(0, 150);
      const date = new Date(text(item.pubDate ?? item.published ?? item.updated ?? item["dc:date"]) || Date.now());
      if (title.length < 3 || !onSite(link, s.domain) || isNaN(date.getTime())) continue;
      // Only headline, source, date and link are stored.
      const { error } = await db.from("news").insert({ title, source: s.name, published: date.toISOString().slice(0, 10), link, approved: auto });
      if (!error) added++;
      else if (error.code !== "23505") console.log("RESULT item skipped:", error.message);
    }
    console.log("RESULT", name, "found:", items.length, "added:", added);
    return { found: items.length, added };
  };
  try {
    if (!timer) return reply(await run((await req.json()).source, false));
    const { data } = await db.from("news_sources").select("name").not("feed_url", "is", null);
    for (const { name } of data ?? []) {
      await run(name, true).catch((e) => console.log("RESULT import failed:", name, e.message));
    }
    return reply({ ok: true });
  } catch (e) {
    console.log("RESULT import failed:", (e as Error).message);
    return reply({ error: (e as Error).message }, 400);
  }
});
