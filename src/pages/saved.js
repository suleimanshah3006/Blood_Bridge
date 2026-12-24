import { supabase } from "../services/supabase.js";
import { shell, requireSession } from "../components/layout.js";
import { cardHTML, loadPhotos, wire, myState } from "../components/cards.js";

const user = await requireSession();
if (user) {
  const { content } = shell("saved", false);
  content.innerHTML = `<h1>Saved posts</h1><div id="list">Loading…</div>`;
  const state = await myState(user);
  const { data } = await supabase.from("saved_requests")
    .select("created_at, requests(*, profiles(full_name))").eq("user_id", user.id).order("created_at", { ascending: false });
  const reqs = (data || []).map((x) => x.requests).filter(Boolean);
  const list = document.getElementById("list");
  list.innerHTML = reqs.length ? reqs.map((r) => cardHTML(r, state)).join("") : '<p class="note">You have not saved any posts yet.</p>';
  wire(list, state); loadPhotos(list);
}
