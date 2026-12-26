import { supabase } from "../services/supabase.js";
import { esc } from "./requestCard.js";

export async function postSocial(list, posts) {
  supabase.rpc("record_views", { ids: posts.map((p) => p.id) }).then(() => {});
  const { data } = await supabase.rpc("post_stats", { ids: posts.map((p) => p.id) });
  for (const s of data ?? []) {
    const card = list.querySelector(`[data-id="${s.id}"]`)?.closest("article");
    if (!card) continue;
    const post = posts.find((p) => p.id === s.id);
    const bar = document.createElement("div");
    bar.innerHTML = `<p class="react"><button data-s="like" aria-pressed="${s.liked}">👍 <span data-raw>${s.likes}</span></button>
      <button data-s="open">💬 <span data-raw>${s.comments}</span></button>
      ${post.mine ? "" : `<button data-s="message">Message</button>`}</p><div></div>`;
    card.append(bar);
    const box = bar.querySelector("div");
    const open = async () => {
      const { data: rows } = await supabase.rpc("comments_of", { post: s.id });
      box.innerHTML = (rows ?? []).map((c) => `<p class="comment"><strong data-raw>${esc(c.author)}</strong> <span class="body">${esc(c.body)}</span>
        ${c.mine ? `<button data-s="remove" data-comment="${c.id}">Delete</button>` : ""}</p>`).join("")
        + `<form><input name="words" maxlength="500" required placeholder="Write a comment"><button>Send</button></form>`;
      box.querySelector("form").onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await supabase.rpc("add_comment", { post: s.id, words: e.target.elements.words.value });
        if (error) alert(error.message); else open();
      };
    };
    bar.onclick = async (e) => {
      const button = e.target.closest("[data-s]");
      if (!button) return;
      const action = button.dataset.s;
      if (action === "open") open();
      if (action === "like") {
        const { error } = await supabase.rpc("toggle_like", { post: s.id });
        if (error) return alert(error.message);
        s.liked = !s.liked; s.likes = Number(s.likes) + (s.liked ? 1 : -1);
        button.setAttribute("aria-pressed", s.liked);
        button.querySelector("span").textContent = s.likes;
      }
      if (action === "remove") { await supabase.rpc("delete_comment", { comment: button.dataset.comment }); open(); }
      if (action === "message") {
        const words = prompt("Your private message");
        if (!words?.trim()) return;
        const { data: person, error } = await supabase.rpc("send_message", { words, post: s.id });
        if (error) alert(error.message); else location.hash = `chat-${person}`;
      }
    };
  }
}
