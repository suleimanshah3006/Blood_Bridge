import { supabase } from "../services/supabase.js";
import { esc } from "./requestCard.js";

// Name, verified tick, ⋯ menu and ✕. Buttons already on the card are moved into the menu.
export function postHead(card, m) {
  const old = [...card.querySelectorAll(':scope > [data-act="edit"], :scope > [data-act="delete"], :scope > [data-act="report"], :scope > [data-act="block"], :scope > p > button[data-id]')];
  card.querySelector(":scope > p:not(.body)")?.remove();
  const name = m.author || "Member";
  const head = document.createElement("div");
  head.className = "head";
  head.innerHTML = `<span class="avatar" data-raw>${esc([...name][0].toUpperCase())}</span>
    <span class="name"><strong data-raw>${esc(name)}</strong>${m.verified ? ' <span class="tick" title="Verified team" aria-label="Verified team">✔</span>' : ""}
      <small data-raw>${new Date(m.created_at).toLocaleString()}</small></span>
    <details><summary aria-label="More">⋯</summary><div class="menu">
      <div class="first">
        ${m.mine ? "" : `<button data-m="yes">Interested</button><button data-m="no">Not interested</button><hr>`}
        <div class="slot"></div><div class="moved"></div><hr><button data-m="more">More options ›</button>
      </div>
      <div class="second" hidden>
        <button data-m="back">← Back</button><hr>
        <button data-m="copy">Copy link</button>
        <button data-m="alert">${m.notify ? "Turn off" : "Turn on"} notifications for this post</button>
        <button data-m="why">Why am I seeing this post?</button>
        ${m.mine ? `<p><small>Added to profiles: <span data-raw>${m.shares}</span></small></p>` : ""}
      </div></div></details>
    ${m.mine ? "" : '<button data-m="no" class="close" aria-label="Hide this post">✕</button>'}`;
  card.prepend(head);
  if (m.mine) old.filter((b) => b.dataset.act === "delete").forEach((b) => b.remove());
  head.querySelector(".moved").append(...old.filter((b) => b.isConnected));
  if (m.mine) supabase.from("posts").select("pinned, comments_off").eq("id", m.id).single().then(({ data }) => {
    if (!data) return;
    const own = head.querySelector(".moved");
    const add = (label, changes) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = async () => {
        const { error } = await supabase.from("posts").update(changes()).eq("id", m.id);
        if (error) return alert("That did not work. Please try again.");
        if ("binned_at" in changes()) card.remove(); else location.reload();
      };
      own.append(b);
    };
    add(data.pinned ? "Unpin post" : "Pin post", () => ({ pinned: !data.pinned }));
    add(data.comments_off ? "Turn comments on" : "Turn comments off", () => ({ comments_off: !data.comments_off }));
    add("Move to bin", () => ({ binned_at: new Date().toISOString() }));
  });
  const [first, second] = [head.querySelector(".first"), head.querySelector(".second")];
  head.addEventListener("click", async (e) => {
    const action = e.target.closest("[data-m]")?.dataset.m;
    if (!action) return;
    if (action === "more" || action === "back") { first.hidden = action === "more"; second.hidden = action === "back"; return; }
    let result;
    if (action === "yes" || action === "no") {
      result = await supabase.rpc("set_interest", { post: m.id, wanted: action === "yes" });
      if (!result.error && action === "no") return card.remove();
    }
    if (action === "alert") {
      result = await supabase.rpc("set_post_alert", { post: m.id, turn_on: !m.notify });
      if (!result.error) { m.notify = !m.notify; e.target.textContent = `${m.notify ? "Turn off" : "Turn on"} notifications for this post`; }
    }
    if (result?.error) alert(result.error.message);
    if (action === "copy") {
      await navigator.clipboard.writeText(`${location.origin}/#post-${m.id}`);
      alert("Link copied. Only members can open it.");
    }
    if (action === "why") alert(m.mine ? "You wrote this post." : "A Blood Bridge member shared it. The newest posts show first.");
    head.querySelector("details").open = false;
  });
}
