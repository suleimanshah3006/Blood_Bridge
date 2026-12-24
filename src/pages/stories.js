import { supabase } from "../services/supabase.js";
import { shell, requireSession, esc, ago } from "../components/layout.js";

const user = await requireSession();
if (user) {
  const { content } = shell("stories", false);
  content.innerHTML = `<h1>Success stories</h1>
    <form id="sf" class="card col"><label for="body">Share your story</label>
    <textarea id="body" rows="3" maxlength="1500" placeholder="How did a donation help you or someone you know?"></textarea>
    <button class="btn" type="submit">Submit story</button><p id="smsg" class="note"></p></form>
    <div id="list">Loading…</div>`;
  async function load() {
    const { data } = await supabase.from("stories").select("*, profiles(full_name)").order("created_at", { ascending: false }).limit(30);
    document.getElementById("list").innerHTML = data?.length ? data.map((s) => `
      <article class="req"><p>${esc(s.body)}</p>
      <small>${esc(s.profiles?.full_name || "A member")} · ${ago(s.created_at)}${s.approved ? "" : " · waiting for approval"}</small></article>`).join("")
      : '<p class="note">No stories yet. Be the first to share one.</p>';
  }
  await load();
  document.getElementById("sf").onsubmit = async (e) => {
    e.preventDefault();
    const body = document.getElementById("body").value.trim();
    if (!body) return;
    const { error } = await supabase.from("stories").insert({ author_id: user.id, body });
    document.getElementById("smsg").textContent = error ? "We could not send your story. Please try again." : "Thank you. Your story will appear after it is approved.";
    if (!error) { document.getElementById("body").value = ""; load(); }
  };
}
