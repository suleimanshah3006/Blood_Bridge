import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";

import { fillAreas } from "../services/areas.js";

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export async function request(main, user, role) {
  main.innerHTML = `
    <h1>Request blood</h1>
    <p class="notice">The patient must pay the donor's transport cost.</p>
    <form>
      <label id="for" hidden>For<select name="person_id"><option value="">Myself or my family</option></select></label>
      <label>Blood group<select name="blood_group" required><option value="">Choose</option>${GROUPS.map((g) => `<option>${g}</option>`).join("")}</select></label>
      <label>Units<input name="units" type="number" min="1" max="10" value="1" required></label>
      <label>Hospital<input name="hospital" minlength="2" maxlength="120" required></label>
      <label>Area<select name="area" required></select></label>
      <label>Needed by<input name="needed_by" type="datetime-local" required></label>
      <label>Contact number (never public)<input name="contact" type="tel" minlength="6" maxlength="20" required></label>
      <label>Note (optional, seen by medical team)<textarea name="note" maxlength="500" rows="3"></textarea></label>
      <button>Send request</button>
      <p role="status"></p>
    </form>
    <h2>My requests</h2>
    <div id="mine">Loading…</div>`;

  const form = main.querySelector("form");
  const status = form.querySelector("[role=status]");
  const mine = main.querySelector("#mine");

  fillAreas(form.elements.area);
  const names = {};
  if (role === "volunteer") {
    const { data } = await supabase.from("people").select("id, name").order("name");
    (data ?? []).forEach((p) => { names[p.id] = p.name; form.elements.person_id.add(new Option(p.name, p.id)); });
    main.querySelector("#for").hidden = false;
  }

  async function load() {
    const { data, error } = await supabase.from("blood_requests").select("*")
      .eq("requester_id", user.id).order("created_at", { ascending: false });
    if (error) { mine.textContent = "Could not load your requests."; return; }
    const donors = (await supabase.rpc("accepted_donors")).data ?? [];
    const accepted = (id) => donors.filter((d) => d.request_id === id)
      .map((d) => `<p>Donor: ${esc(d.full_name)}, <a href="tel:${esc(d.phone)}">${esc(d.phone)}</a></p>`).join("");
    mine.innerHTML = data.map((r) => requestCard(r, (r.person_id ? `<p>For: ${esc(names[r.person_id] || "registered person")}</p>` : "") + `<p>Status: <strong>${esc(r.status)}</strong></p>` + accepted(r.id) +
      (["pending", "verified"].includes(r.status) ? `<button data-id="${r.id}">Cancel</button>` : ""))).join("")
      || `<p class="empty">You have no requests yet.</p>`;
  }

  mine.onclick = async (e) => {
    const id = e.target.dataset.id;
    if (!id || !confirm("Cancel this request?")) return;
    const { error } = await supabase.rpc("cancel_request", { request_id: id });
    if (error) alert(error.message);
    load();
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const when = new Date(f.needed_by);
    if (when <= new Date()) { status.textContent = "Choose a time in the future."; return; }
    const button = form.querySelector("button");
    button.disabled = true;
    const { error } = await supabase.from("blood_requests").insert({
      ...f, person_id: f.person_id || null, units: Number(f.units), needed_by: when.toISOString(), note: f.note.trim() || null });
    button.disabled = false;
    status.textContent = error ? (error.code === "P0001" ? error.message : "Could not send. Check your entries.") : "Sent. It will show publicly after medical verification.";
    if (!error) { form.reset(); load(); }
  };
  load();
}
