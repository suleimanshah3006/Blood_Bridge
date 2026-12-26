import { addVideo } from "../components/video.js";
import { icon } from "../components/icons.js";
import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";
import { feed } from "./feed.js";

export async function home(main, session, role) {
  main.className = "wide";
  main.innerHTML = `<div class="home">
    <div class="side"></div>
    <aside><h2>Latest news</h2><div class="news">Loading…</div></aside>
    <div><div class="start"></div><div class="stories"></div><div class="urgent"></div><div class="posts"></div></div></div>`;
  const posts = main.querySelector(".posts");
  if (session) { feed(posts, role); social(main, posts, session.user); }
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

const first = (name) => esc([...(name || "?")][0].toUpperCase());

async function social(main, posts, user) {
  const form = posts.querySelector("form");
  const extra = [posts.querySelector(".tabs"), posts.querySelector(".notice"), form];
  extra.forEach((el) => (el.hidden = true));
  const open = (story) => {
    extra.slice(1).forEach((el) => (el.hidden = false));
    form.elements.story.checked = story;
    form.elements.body.focus();
  };
  const [me, stories] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).single(),
    supabase.rpc("feed", { view: "stories" }),
  ]);
  const name = me.data?.full_name || "Member";
  const start = main.querySelector(".start");
  start.innerHTML = `<div class="card composer"><a class="avatar" href="#profile" data-raw>${first(name)}</a>
    <button>What's on your mind?</button></div>`;
  start.querySelector("button").onclick = () => open(false);
  addVideo(form, start.querySelector(".composer"));

  const strip = main.querySelector(".stories");
  strip.innerHTML = `<button class="story new"><span class="avatar">+</span>Create story</button>` +
    (stories.data ?? []).filter((s) => s.approved).slice(0, 10).map((s) =>
      `<a class="story" href="#stories" data-raw><span class="avatar">${first(s.author)}</span><span>${esc(s.body.slice(0, 60))}</span><strong>${esc(s.author)}</strong></a>`).join("");
  strip.querySelector(".new").onclick = () => open(true);

  main.querySelector(".side").innerHTML = `<a href="#profile"><span class="avatar" data-raw>${first(name)}</span><span data-raw>${esc(name)}</span></a>` +
    [["blood", "blood", "Blood"], ["saved", "saved", "Saved"], ["stories", "stories", "Stories"],
     ["matches", "donor", "Help as a donor"], ["news", "news", "News"], ["settings", "settings", "Settings"]]
      .map(([hash, name, label]) => `<a href="#${hash}">${icon(name)}<span>${label}</span></a>`).join("");
}
