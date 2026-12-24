import { supabase } from "../services/supabase.js";
import { shell, requireSession, esc, ago } from "../components/layout.js";

const user = await requireSession();
if (user) {
  const { content } = shell("profile", false);
  content.innerHTML = `<div id="me">Loading…</div><h2>My requests</h2><div id="mine"></div>`;

  async function load() {
    const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).single();
    const { data: st } = await supabase.from("donor_stats").select("times_donated,last_donated_on").eq("donor_id", user.id).maybeSingle();
    document.getElementById("me").innerHTML = `
      <div class="card"><div class="avatar" aria-hidden="true">${esc((p?.full_name || "?")[0])}</div>
      <div><h1>${esc(p?.full_name)}</h1>
      <p>${esc(p?.blood_group || "")}${p?.area ? " · " + esc(p.area) : ""}</p>
      <p><b>${st?.times_donated || 0}</b> time${st?.times_donated === 1 ? "" : "s"} donated${st?.last_donated_on ? " · last on " + esc(st.last_donated_on) : ""}</p></div></div>`;

    const { data: mine } = await supabase.from("requests")
      .select("*, responses(id,status,donor_id,profiles(full_name,blood_group))")
      .eq("patient_id", user.id).order("created_at", { ascending: false });
    const ids = [...new Set((mine || []).flatMap((r) => r.responses.map((x) => x.donor_id)))];
    const { data: cs } = ids.length ? await supabase.from("contacts").select("user_id,phone").in("user_id", ids) : { data: [] };
    const phone = Object.fromEntries((cs || []).map((c) => [c.user_id, c.phone]));
    document.getElementById("mine").innerHTML = mine?.length ? mine.map((r) => `
      <article class="req" data-id="${r.id}">
        <div class="row"><span class="grp">${esc(r.blood_group)}</span><span class="tag">${esc(r.status)}</span></div>
        <div>${r.units} unit(s) at ${esc(r.hospital)} · ${ago(r.created_at)}</div>
        ${r.responses.length ? "<b>Donors who offered:</b>" : '<p class="note">No offers yet.</p>'}
        ${r.responses.map((x) => `<div class="offer"><span>${esc(x.profiles?.full_name)} (${esc(x.profiles?.blood_group)}) ·
          ${phone[x.donor_id] ? `<a href="tel:${esc(phone[x.donor_id])}">${esc(phone[x.donor_id])}</a>` : ""}
          ${x.status === "donated" ? " · donated" : ""}</span>
          ${x.status === "accepted" ? `<button class="btn sm" data-confirm="${x.id}">Confirm donation</button>` : ""}</div>`).join("")}
        ${r.status === "open" ? `<button class="btn ghost sm" data-close="${r.id}">Close request</button>` : ""}
      </article>`).join("") : '<p class="note">You have not posted a request.</p>';
  }
  await load();
  document.getElementById("mine").onclick = async (e) => {
    const c = e.target.closest("[data-confirm]"), x = e.target.closest("[data-close]");
    if (c) { c.disabled = true; await supabase.rpc("confirm_donation", { p_response: c.dataset.confirm }); await load(); }
    if (x) { x.disabled = true; await supabase.from("requests").update({ status: "closed" }).eq("id", x.dataset.close); await load(); }
  };
}
