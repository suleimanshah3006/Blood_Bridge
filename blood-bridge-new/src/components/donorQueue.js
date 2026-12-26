import { supabase } from "../services/supabase.js";
import { esc } from "./requestCard.js";

export async function donorQueue(box) {
  const { data, error } = await supabase.rpc("donors_waiting");
  box.innerHTML = "<h2>Donor approval</h2><p>Check the person and their blood test before you approve.</p>" +
    (error ? "<p>Could not load.</p>" : data.map((d) => `
    <article class="card"><h3 data-raw>${esc(d.full_name)}</h3>
      <p>${esc(d.blood_group)} · ${esc(d.area)} · ${esc(d.phone)}</p>
      <p>${esc(d.date_of_birth)} · ${esc(d.weight_kg)} kg</p>
      <button data-person="${d.id}" data-approve="${d.approved ? "no" : "yes"}">${d.approved ? "Remove approval" : "Approve donor"}</button></article>`).join("")
      || `<p class="empty">No donors waiting.</p>`);
  box.onclick = async (e) => {
    const { person, approve } = e.target.dataset;
    if (!person || !confirm("Are you sure?")) return;
    const { error } = await supabase.rpc("set_donor_verified", { person, approve: approve === "yes" });
    if (error) alert(error.message);
    donorQueue(box);
  };
}
