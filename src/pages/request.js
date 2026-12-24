import { supabase } from "../services/supabase.js";
const $ = (id) => document.getElementById(id);
let coords = null;
function say(text, isErr) { const m = $("msg"); m.textContent = text; m.className = isErr ? "err" : "ok"; }

const { data: { session } } = await supabase.auth.getSession();
if (!session) location.href = "signup.html";
const uid = session?.user.id;

$("loc").onclick = () => {
  navigator.geolocation.getCurrentPosition(
    (p) => {
      coords = { lat: +p.coords.latitude.toFixed(3), lng: +p.coords.longitude.toFixed(3) };
      $("locnote").textContent = "Location added.";
    },
    () => say("We could not get your location. Donors can only be matched if you allow it.", true)
  );
};

$("form").onsubmit = async (e) => {
  e.preventDefault();
  const btn = $("submit"); btn.disabled = true;
  try {
    if (!$("bg").value || !$("hospital").value.trim()) throw new Error("Please choose a blood group and enter the hospital.");
    let photo_path = null;
    const file = $("photo").files[0];
    if (file) {
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) throw new Error("Please choose an image smaller than 5 MB.");
      photo_path = `${uid}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("request-photos").upload(photo_path, file);
      if (error) throw new Error("The photo could not be uploaded.");
    }
    const { data, error } = await supabase.from("requests").insert({
      patient_id: uid, blood_group: $("bg").value, units: +$("units").value || 1,
      hospital: $("hospital").value.trim(), area: $("area").value.trim() || null,
      urgency: $("urgency").value, details: $("details").value.trim() || null,
      photo_path, lat: coords?.lat ?? null, lng: coords?.lng ?? null,
    }).select().single();
    if (error) throw new Error("We could not post your request. Please try again.");
    const { data: donors } = await supabase.rpc("nearby_donors", { p_request: data.id });
    say(donors?.length
      ? `Request posted. ${donors.length} matching donor(s) are nearby.`
      : "Request posted. No matching donors nearby yet. We will keep it open.");
    $("form").reset(); coords = null; setTimeout(() => (location.href = "feed.html"), 2500);
  } catch (err) { say(err.message, true); }
  btn.disabled = false;
};
