import { supabase } from "../services/supabase.js";
import { requestCard, esc } from "../components/requestCard.js";

export async function matches(main) {
  main.innerHTML = `
    <h1>Requests you can help</h1>
    <p>Medical staff make the final decision on whether you can donate.</p>
    <div id="matches">Loading…</div>`;
  const list = main.querySelector("#matches");

  async function load() {
    const { data, error } = await supabase.rpc("my_matches");
    if (error) { list.textContent = "Could not load. Please reload."; return; }
    list.innerHTML = data.map((r) => requestCard(r, `
      ${r.km === null ? "" : `<p>About ${r.km} km between area centres</p>`}
      ${r.response ? `<p>Your answer: <strong>${esc(r.response)}</strong></p>` : ""}
      ${r.contact ? `<p>Contact: <a href="tel:${esc(r.contact)}">${esc(r.contact)}</a></p>` : ""}
      ${r.response === "accepted" ? "" : `<button data-id="${r.id}" data-accept="yes">Accept</button>`}
      ${r.response === "declined" ? "" : `<button data-id="${r.id}" data-accept="no">Decline</button>`}`)).join("")
      || `<p class="empty">No matching requests. Check that your profile has phone, blood group, area, date of birth and weight, and that "Available to donate" is ticked.</p>`;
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
