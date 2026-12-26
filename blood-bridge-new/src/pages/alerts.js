import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";
import { updateBell } from "../components/header.js";

export async function alerts(main, user) {
  main.innerHTML = `<h1>Notifications</h1><div id="alerts">Loading…</div><div id="post-alerts"></div>`;
  supabase.rpc("my_post_alerts").then(({ data }) => {
    main.querySelector("#post-alerts").innerHTML = (data ?? []).map((p) => `<a class="card chat" href="#post-${p.id}"><strong>New comments</strong><span class="body">${esc(p.body.slice(0, 80))}</span></a>`).join("");
  });
  const list = main.querySelector("#alerts");

  async function load() {
    const { data, error } = await supabase.rpc("my_notifications");
    if (error) { list.textContent = "Could not load. Please reload."; return; }
    const dash = (await supabase.rpc("my_dashboard").maybeSingle()).data;
    const reminder = dash?.reminder_due
      ? `<article class="card">${dash.reminder_new ? "<p><strong>New</strong></p>" : ""}<p>You may be eligible to donate again. Medical staff confirm eligibility.</p><a href="#dashboard">Open dashboard or turn reminders off</a></article>` : "";
    list.innerHTML = reminder + data.map((n) => requestCard(n,
      (n.unread ? "<p><strong>New</strong></p>" : "") +
      (n.kind === "accepted"
        ? `<p>${esc(n.donor_name)} accepted your request.</p><a href="#request">See contact</a>`
        : n.response === "accepted" ? `<p>You accepted.</p><a href="#matches">See contact</a>`
        : n.response === "declined" ? `<p>You answered: Not now</p><a href="#matches">Change answer</a>`
        : `<button data-id="${n.request_id}" data-accept="yes">I can donate</button>
           <button data-id="${n.request_id}" data-accept="no">Not now</button>`))).join("");
    if (!list.innerHTML) list.innerHTML = `<p class="empty">No notifications.</p>`;
    const unread = data.filter((n) => n.unread).map((n) => n.id);
    if (unread.length) await supabase.rpc("mark_read", { ids: unread });
    if (dash?.reminder_new) await supabase.from("profiles").update({ reminder_seen: dash.last_date }).eq("id", user.id);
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
