import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";
import { feed } from "./feed.js";

export async function home(main, session, role) {
  main.className = "wide";
  main.innerHTML = `<div class="home">
    <aside><h2>Latest news</h2><div class="news">Loading…</div></aside>
    <div><div class="urgent"></div><div class="posts"></div></div></div>`;
  const posts = main.querySelector(".posts");
  if (session) feed(posts, role);
  else posts.innerHTML = `<h1>Blood Bridge</h1><p>Connecting blood donors and patients in Cox's Bazar.</p>
    <div class="actions"><a class="btn" href="#login">Request blood</a><a class="btn outline" href="#signup">Become a donor</a></div>`;
  if (!supabase) return;
  const [urgent, news] = await Promise.all([
    supabase.rpc("public_requests"),
    supabase.from("news").select("title, source, published, link").eq("approved", true)
      .order("published", { ascending: false }).order("created_at", { ascending: false }).limit(10),
  ]);
  main.querySelector(".urgent").innerHTML = urgent.data?.length
    ? `<h2>Verified urgent requests</h2>${urgent.data.slice(0, 2).map((r) => requestCard(r)).join("")}<p><a href="#blood">All blood requests</a></p>` : "";
  main.querySelector(".news").innerHTML = (news.data ?? []).map((n) => `
    <article class="card"><p><a data-raw href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a></p>
    <p><small>${esc(n.source)} · ${new Date(n.published + "T00:00:00").toLocaleDateString()}</small></p></article>`).join("")
    || `<p class="empty">No news yet.</p>`;
}
