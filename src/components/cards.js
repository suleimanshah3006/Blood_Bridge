import { supabase } from "../services/supabase.js";
import { esc, ago } from "./layout.js";

const URG = { urgent: "Urgent", today: "Today", this_week: "This week" };

export function cardHTML(r, { user, saved, responded }) {
  const mine = r.patient_id === user.id;
  return `<article class="req" data-id="${r.id}">
    <div class="row"><span class="grp">${esc(r.blood_group)}</span><span class="tag">${URG[r.urgency] || ""}</span></div>
    <div><b>${r.units} unit${r.units > 1 ? "s" : ""}</b> needed at ${esc(r.hospital)}${r.area ? ", " + esc(r.area) : ""}</div>
    ${r.details ? `<p>${esc(r.details)}</p>` : ""}
    ${r.photo_path ? `<img class="photo" alt="Photo shared by the patient" data-photo="${esc(r.photo_path)}" hidden>` : ""}
    <small>Posted by ${esc(r.profiles?.full_name || "a member")} · ${ago(r.created_at)}</small>
    <div class="acts">
      ${mine ? '<span class="note">Your request</span>'
        : `<button class="btn sm" data-act="donate" ${responded.has(r.id) ? "disabled" : ""}>${responded.has(r.id) ? "You offered to donate" : "I can donate"}</button>`}
      <button class="btn ghost sm" data-act="save">${saved.has(r.id) ? "Saved" : "Save"}</button>
    </div>
  </article>`;
}

export async function loadPhotos(root) {
  for (const img of root.querySelectorAll("img[data-photo]")) {
    const { data } = await supabase.storage.from("request-photos").createSignedUrl(img.dataset.photo, 3600);
    if (data?.signedUrl) { img.src = data.signedUrl; img.hidden = false; }
  }
}

export function wire(root, { user, saved, responded }) {
  root.onclick = async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const id = b.closest("[data-id]").dataset.id;
    b.disabled = true;
    if (b.dataset.act === "donate") {
      const { error } = await supabase.from("responses").insert({ request_id: id, donor_id: user.id, status: "accepted" });
      if (error && error.code !== "23505") { b.textContent = "Try again"; b.disabled = false; return; }
      responded.add(id); b.textContent = "You offered to donate";
    } else if (saved.has(id)) {
      await supabase.from("saved_requests").delete().eq("user_id", user.id).eq("request_id", id);
      saved.delete(id); b.textContent = "Save"; b.disabled = false;
    } else {
      await supabase.from("saved_requests").insert({ user_id: user.id, request_id: id });
      saved.add(id); b.textContent = "Saved"; b.disabled = false;
    }
  };
}

export async function myState(user) {
  const [{ data: sv }, { data: rs }] = await Promise.all([
    supabase.from("saved_requests").select("request_id").eq("user_id", user.id),
    supabase.from("responses").select("request_id").eq("donor_id", user.id),
  ]);
  return { user, saved: new Set((sv || []).map((x) => x.request_id)), responded: new Set((rs || []).map((x) => x.request_id)) };
}
