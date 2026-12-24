import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export async function request(main, user) {
  main.innerHTML = `
    <h1>Request blood</h1>
    <p class="notice">The patient must pay the donor's transport cost.</p>
    <form>
      <label>Blood group<select name="blood_group" required><option value="">Choose</option>${GROUPS.map((g) => `<option>${g}</option>`).join("")}</select></label>
      <label>Units<input name="units" type="number" min="1" max="10" value="1" required></label>
      <label>Hospital<input name="hospital" minlength="2" maxlength="120" required></label>
      <label>Area<input name="area" minlength="2" maxlength="100" required></label>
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

  async function load() {
    const { data, error } = await supabase.from("blood_requests").select("*")
      .eq("requester_id", user.id).order("created_at", { ascending: false });
    if (error) { mine.textContent = "Could not load your requests."; return; }
    mine.innerHTML = data.map((r) => requestCard(r, `<p>Status: <strong>${esc(r.status)}</strong></p>` +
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
      ...f, units: Number(f.units), needed_by: when.toISOString(), note: f.note.trim() || null });
    button.disabled = false;
    status.textContent = error ? "Could not send. Check your entries." : "Sent. It will show publicly after medical verification.";
    if (!error) { form.reset(); load(); }
  };
  load();
}
