import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";
import { updateBell } from "../components/header.js";

export async function alerts(main) {
  main.innerHTML = `<h1>Notifications</h1><div id="alerts">Loading…</div>`;
  const list = main.querySelector("#alerts");

  async function load() {
    const { data, error } = await supabase.rpc("my_notifications");
    if (error) { list.textContent = "Could not load. Please reload."; return; }
    list.innerHTML = data.map((n) => requestCard(n,
      (n.unread ? "<p><strong>New</strong></p>" : "") +
      (n.kind === "accepted"
        ? `<p>${esc(n.donor_name)} accepted your request.</p><a href="#request">See contact</a>`
        : n.response === "accepted" ? `<p>You accepted.</p><a href="#matches">See contact</a>`
        : n.response === "declined" ? `<p>You answered: Not now</p><a href="#matches">Change answer</a>`
        : `<button data-id="${n.request_id}" data-accept="yes">I can donate</button>
           <button data-id="${n.request_id}" data-accept="no">Not now</button>`))).join("")
      || `<p class="empty">No notifications.</p>`;
    const unread = data.filter((n) => n.unread).map((n) => n.id);
    if (unread.length) await supabase.rpc("mark_read", { ids: unread });
    updateBell();
  }

  list.onclick = async (e) => {
    const { id, accept } = e.target.dataset;
    if (!id) return;
    if (accept === "yes" && !confirm("Share your name and phone number with this patient?")) return;
    const { error } = await supabase.rpc("respond_request", { req: id, accept: accept === "yes" });
    if (error) alert(error.message);
    load();
  };
  load();
}
