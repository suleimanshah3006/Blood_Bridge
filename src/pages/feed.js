import { supabase } from "../services/supabase.js";
import { shell, requireSession, esc, ago } from "../components/layout.js";
import { cardHTML, loadPhotos, wire, myState } from "../components/cards.js";

const user = await requireSession();
if (user) {
  const { content, side } = shell("feed", true);
  content.innerHTML = `
    <a class="compose" href="request.html"><span>Need blood? Post a request</span><b>Post</b></a>
    <h1>Blood requests</h1><div id="list" aria-live="polite">Loading…</div>`;
  side.innerHTML = `<h2>Latest news</h2><div id="news">Loading…</div>`;

  const state = await myState(user);
  const { data: reqs } = await supabase.from("requests").select("*, profiles(full_name)")
    .eq("status", "open").order("created_at", { ascending: false }).limit(30);
  const list = document.getElementById("list");
  list.innerHTML = reqs?.length ? reqs.map((r) => cardHTML(r, state)).join("") : '<p class="note">No open requests right now.</p>';
  wire(list, state); loadPhotos(list);

  const { data: news } = await supabase.from("news").select("*").order("created_at", { ascending: false }).limit(5);
  document.getElementById("news").innerHTML = news?.length
    ? news.map((n) => `<div class="news"><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${ago(n.created_at)}</small></div>`).join("")
    : '<p class="note">No news yet.</p>';
}
