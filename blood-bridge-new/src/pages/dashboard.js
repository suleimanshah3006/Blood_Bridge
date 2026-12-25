import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";
import { updateBell } from "../components/header.js";

const CARDS = { total: "Total donations", last: "Last donation", next: "Next likely eligible date", open: "My open requests", history: "Donation history" };
const day = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString() : "Not recorded");

export async function dashboard(main, user) {
  main.innerHTML = "<p>Loading…</p>";
  const [dash, history, open] = await Promise.all([
    supabase.rpc("my_dashboard").single(),
    supabase.rpc("my_donations"),
    supabase.from("blood_requests").select("blood_group, hospital, status")
      .eq("requester_id", user.id).in("status", ["pending", "verified"]).gt("needed_by", new Date().toISOString()),
  ]);
  if (dash.error || history.error || open.error) { main.textContent = "Could not load your dashboard. Please reload."; return; }
  const d = dash.data;
  const hidden = new Set(d.hidden_cards);
  const list = (rows, text, none) => rows.length ? `<ul>${rows.map((r) => `<li>${text(r)}</li>`).join("")}</ul>` : `<p>${none}</p>`;
  const body = {
    total: `<p class="big">${d.total}</p>`,
    last: `<p class="big">${day(d.last_date)}</p>`,
    next: `<p class="big">${d.next_date ? day(d.next_date) : "Not recorded"}</p><p>Medical staff confirm eligibility.</p>`,
    open: list(open.data, (r) => `${esc(r.blood_group)} at ${esc(r.hospital)} (${esc(r.status)})`, "No open requests."),
    history: list(history.data, (r) => `${day(r.donated)} · ${esc(r.hospital)}, ${esc(r.area)}`, "No confirmed donations yet."),
  };

  main.innerHTML = `
    <h1>Dashboard</h1>
    ${d.reminder_due ? `<p class="notice">You may be eligible to donate again. Medical staff confirm eligibility.</p>` : ""}
    <div id="cards">${Object.keys(CARDS).map((k) =>
      `<section class="card" data-card="${k}" ${hidden.has(k) ? "hidden" : ""}><h3>${CARDS[k]}</h3>${body[k]}</section>`).join("")}</div>
    <h2>Settings</h2>
    <form>
      ${Object.keys(CARDS).map((k) => `<label class="check"><input type="checkbox" name="card" value="${k}" ${hidden.has(k) ? "" : "checked"}>Show ${CARDS[k].toLowerCase()}</label>`).join("")}
      <label class="check"><input type="checkbox" name="remind" ${d.remind ? "checked" : ""}>Remind me when I may be eligible</label>
      <button>Save</button>
      <p role="status"></p>
    </form>`;

  const form = main.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const hidden_cards = [...form.querySelectorAll('[name="card"]:not(:checked)')].map((i) => i.value);
    const { error } = await supabase.from("profiles")
      .update({ hidden_cards, remind: form.elements.remind.checked }).eq("id", user.id);
    if (error) { form.querySelector("[role=status]").textContent = "Could not save."; return; }
    updateBell();
    dashboard(main, user);
  };
}
