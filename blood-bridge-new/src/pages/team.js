import { supabase } from "../services/supabase.js";
import { testQueue, adminExtras } from "../components/teamExtras.js";
import { donorQueue } from "../components/donorQueue.js";
import { requestCard, esc } from "../components/requestCard.js";

export async function team(main, role) {
  if (role === "admin") {
    main.innerHTML = `
      <h1>Medical team</h1>
      <form>
        <label>Member's email<input name="email" type="email" required></label>
        <button value="add">Give medical role</button>
        <button value="remove">Remove medical role</button>
        <p role="status"></p>
      </form>`;
    const form = main.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await supabase.rpc("set_medical", {
        target_email: form.elements.email.value, is_medical: e.submitter.value === "add" });
      form.querySelector("[role=status]").textContent = error ? error.message : "Done.";
    };
    const extra = document.createElement("div");
    main.append(extra);
    adminExtras(extra);
    return;
  }

  main.innerHTML = `<h1>Verify requests</h1><div id="queue">Loading…</div><div id="donors"></div><div id="tests"></div>`;
  donorQueue(main.querySelector("#donors"));
  testQueue(main.querySelector("#tests"));
  const queue = main.querySelector("#queue");

  async function load() {
    const { data, error } = await supabase.from("blood_requests").select("*")
      .in("status", ["pending", "verified"]).order("needed_by");
    if (error) { queue.textContent = "Could not load requests."; return; }
    const button = (r, to, text) => `<button data-id="${r.id}" data-to="${to}">${text}</button>`;
    queue.innerHTML = data.map((r) => requestCard(r, `
      <p>Contact: <a href="tel:${esc(r.contact)}">${esc(r.contact)}</a></p>
      <p>${esc(r.note)}</p>
      ${r.person_id ? "<p>Sent by a volunteer for a registered person</p>" : ""}
      <p>Status: <strong>${esc(r.status)}</strong></p>
      ${r.status === "pending" ? button(r, "verified", "Verify") + " " + button(r, "cancelled", "Reject")
        : `<button data-donors="${r.id}">Show donors</button> ` + button(r, "fulfilled", "Mark fulfilled") + ` <button data-more="${r.id}">Alert more donors</button><div></div>`}`)).join("")
      || `<p class="empty">Nothing waiting.</p>`;
  }

  queue.onclick = async (e) => {
    const { id, to, donors, confirmReq, donor, more } = e.target.dataset;
    if (more) {
      const { data, error } = await supabase.rpc("alert_more", { req: more });
      alert(error ? error.message : `More donors alerted: ${data}`);
      return;
    }
    if (donor) {
      if (!confirm("Confirm this person has donated?")) return;
      const { error } = await supabase.rpc("confirm_donation", { req: confirmReq, donor });
      if (error) alert(error.message);
      else e.target.replaceWith("Donation confirmed");
      return;
    }
    if (donors) {
      const box = e.target.parentElement.querySelector("div");
      const { data, error } = await supabase.rpc("medical_matches", { req: donors });
      const accepted = (await supabase.rpc("medical_accepted", { req: donors })).data ?? [];
      box.innerHTML = accepted.map((a) => `<p>Accepted: ${esc(a.full_name)} · ${esc(a.phone)} ${a.confirmed
        ? "· Donation confirmed" : `<button data-confirm-req="${donors}" data-donor="${a.donor_id}">Confirm donation</button>`}</p>`).join("")
        + (error ? esc(error.message) : data.map((d, i) =>
        `<p>${i + 1}. ${esc(d.full_name)} · ${esc(d.blood_group)} · ${esc(d.area ?? "no area")}${d.km === null ? "" : ` · ${d.km} km`}
         · ${esc(d.response ?? "no answer")}${d.phone ? ` · ${esc(d.phone)}` : ""}</p>`).join("") || "<p>No matching donors yet.</p>");
      return;
    }
    if (!id || !confirm("Are you sure?")) return;
    const { error } = await supabase.rpc("review_request", { request_id: id, new_status: to });
    if (error) alert(error.message);
    load();
  };
  load();
}
