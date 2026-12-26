import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";
import { postSocial } from "../components/postSocial.js";

export async function post(main, id) {
  main.textContent = "Loading…";
  const { data } = await supabase.rpc("post_meta", { ids: [id] });
  const p = data?.[0];
  if (!p) { main.innerHTML = `<p class="empty">This post is not available</p>`; return; }
  main.innerHTML = `<article class="card"><p class="body" data-id="${p.id}">${esc(p.body)}</p></article>`;
  postSocial(main, [p], true);
  supabase.rpc("seen_post", { post: id }).then(() => {});
}
