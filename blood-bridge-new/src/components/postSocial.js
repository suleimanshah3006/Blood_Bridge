import { supabase } from "../services/supabase.js";
import { postHead } from "./postHead.js";
import { showVideos } from "./video.js";
import { icon } from "./icons.js";
import { esc } from "./requestCard.js";

const REACTIONS = { ok: ["👍", "OK"], funny: ["😄", "Funny"], strength: ["💪", "Strength and hope"], celebrate: ["🎉", "Celebrate"], sad: ["😢", "Sad"] };

export async function postSocial(list, posts, showHidden = false) {
  supabase.rpc("record_views", { ids: posts.map((p) => p.id) }).then(() => {});
  const { data } = await supabase.rpc("post_extras", { ids: posts.map((p) => p.id) });
  const meta = (await supabase.rpc("post_meta", { ids: posts.map((p) => p.id) })).data ?? [];
  for (const s of data ?? []) {
    const card = list.querySelector(`[data-id="${s.id}"]`)?.closest("article");
    if (!card) continue;
    const post = posts.find((p) => p.id === s.id);
    const m = meta.find((x) => x.id === s.id);
    if (m && m.interested === false && !m.mine && !showHidden) { card.remove(); continue; }
    if (m) { post.mine = m.mine; postHead(card, m); }
    const bar = document.createElement("div");
    const draw = () => {
      const used = Object.keys(REACTIONS).filter((k) => Number(s.reactions[k]) > 0);
      const total = used.reduce((n, k) => n + Number(s.reactions[k]), 0);
      const mine = REACTIONS[s.mine_reaction];
      const more = (post.mine ? "" : (s.allow_save || s.shared ? `<button data-s="profile">${s.shared ? "Remove from profile" : "Add to profile"}</button>` : "")
        + `<button data-s="message">Message</button>`);
      bar.querySelector(".bar-row").innerHTML = `
        <span class="like"><span class="picker" hidden>${Object.entries(REACTIONS).map(([k, [face, label]]) =>
          `<button data-s="react" data-kind="${k}" aria-pressed="${s.mine_reaction === k}" aria-label="${label}" title="${label}">${face}</button>`).join("")}</span>
          <button data-s="pick" aria-label="${mine ? mine[1] : "React"}" aria-pressed="${Boolean(mine)}">${mine ? mine[0] : icon("like")} <span data-raw>${total || ""}</span></button></span>
        <button data-s="open" aria-label="Comment">${icon("comment")} <span data-raw>${s.comments || ""}</span></button>
        ${s.allow_save || post.mine ? `<button data-s="share" aria-label="Share">${icon("share")}</button>` : ""}
        ${s.allow_save || post.mine || s.saved ? `<button data-s="save" aria-pressed="${s.saved}" aria-label="${s.saved ? "Unsave" : "Save"}">${icon("saved")}</button>` : ""}
        <span class="faces" data-raw>${used.map((k) => REACTIONS[k][0]).join("")}</span>`;
      const slot = card.querySelector(".slot");
      if (slot) slot.innerHTML = more + (s.allow_save || post.mine || s.saved ? `<button data-s="save">${s.saved ? "Unsave post" : "Save post"}</button>` : "");
    };
    bar.innerHTML = `<div class="bar-row"></div><div></div>`;
    draw();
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
    card.addEventListener("click", async (e) => {
      const button = e.target.closest("[data-s]");
      if (!button) return;
      const action = button.dataset.s;
      if (action === "pick") { const picker = bar.querySelector(".picker"); picker.hidden = !picker.hidden; return; }
      if (action === "open") open();
      let result;
      if (action === "react") {
        const kind = button.dataset.kind;
        result = await supabase.rpc("react", { post: s.id, kind });
        if (!result.error) {
          if (s.mine_reaction) s.reactions[s.mine_reaction] -= 1;
          s.mine_reaction = s.mine_reaction === kind ? null : kind;
          if (s.mine_reaction) s.reactions[kind] = (Number(s.reactions[kind]) || 0) + 1;
        }
      }
      if (action === "save") {
        result = s.saved ? await supabase.from("saved").delete().eq("post_id", s.id) : await supabase.from("saved").insert({ post_id: s.id });
        if (!result.error) s.saved = !s.saved;
      }
      if (action === "profile") {
        result = await supabase.rpc("toggle_share", { post: s.id });
        if (!result.error) s.shared = !s.shared;
      }
      if (result) return result.error ? alert(result.error.message) : draw();
      if (action === "share") {
        const data = { title: "Blood Bridge", text: post.body, url: location.origin };
        if (navigator.share) await navigator.share(data).catch(() => {});
        else { await navigator.clipboard.writeText(`${data.text}\n${data.url}`); alert("Copied. You can paste it anywhere."); }
      }
      if (action === "remove") { await supabase.rpc("delete_comment", { comment: button.dataset.comment }); open(); }
      if (action === "message") {
        const words = prompt("Your private message");
        if (!words?.trim()) return;
        const { data: person, error } = await supabase.rpc("send_message", { words, post: s.id });
        if (error) alert(error.message); else location.hash = `chat-${person}`;
      }
    });
  }
  showVideos(list, posts);
}
