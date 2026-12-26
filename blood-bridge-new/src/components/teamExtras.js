import { supabase } from "../services/supabase.js";
import { esc } from "./requestCard.js";

const GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export async function testQueue(box) {
  const { data, error } = await supabase.rpc("medical_tests");
  box.innerHTML = "<h2>Blood test requests</h2>" + (error ? "<p>Could not load.</p>" : data.map((t) => `
    <article class="card"><h3>${esc(t.name)}</h3><p>${esc(t.area)} · ${esc(t.phone || "no phone")}</p>
      <label>Result<select><option value="">Choose</option>${GROUPS.map((g) => `<option>${g}</option>`).join("")}</select></label>
      <p><button data-test="${t.id}">Record result</button></p></article>`).join("") || `<p class="empty">No tests waiting.</p>`);
  box.onclick = async (e) => {
    const id = e.target.dataset.test;
    if (!id) return;
    const group = e.target.closest("article").querySelector("select").value;
    if (!group || !confirm(`Record ${group}?`)) return;
    const { error } = await supabase.rpc("record_result", { test: id, group_found: group });
    if (error) alert(error.message);
    testQueue(box);
  };
}

export async function adminExtras(box) {
  box.innerHTML = `
    <h2>Volunteers</h2>
    <form><label>Member's email<input name="email" type="email" required></label>
      <button value="add">Approve volunteer</button><button value="remove">Remove volunteer</button><p role="status"></p></form>
    <h2>Recent changes</h2><div></div>`;
  const form = box.querySelector("form");
  const log = box.querySelector("div");
  async function load() {
    const { data } = await supabase.rpc("recent_changes");
    log.innerHTML = (data ?? []).map((c) => `<p><small>${new Date(c.at).toLocaleString()} · ${esc(c.who || "system")} · ${esc(c.action)} ${esc(c.table_name)} ${esc(c.fields)}</small></p>`).join("") || "<p>No changes yet.</p>";
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.rpc("set_volunteer", { target_email: form.elements.email.value, is_volunteer: e.submitter.value === "add" });
    form.querySelector("[role=status]").textContent = error ? error.message : "Done.";
    load();
  };
  load();
}
