import { supabase } from "../services/supabase.js";
const $ = (id) => document.getElementById(id);
let phone = "", coords = null;

function show(step) {
  ["step-phone", "step-code", "step-profile"].forEach((s) => ($(s).hidden = s !== step));
  $("msg").className = "";
}
function say(text, isErr) { const m = $("msg"); m.textContent = text; m.className = isErr ? "err" : "ok"; }
function normalize(raw) {
  const d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d;
  if (d.startsWith("880")) return "+" + d;
  if (d.startsWith("0")) return "+88" + d;
  return "+880" + d;
}
async function busy(btn, fn) {
  btn.disabled = true;
  try { await fn(); } catch (e) { say(e.message || "Something went wrong. Please try again.", true); }
  btn.disabled = false;
}

(async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return;
  const { data: p } = await supabase.from("profiles").select("id").eq("id", session.user.id).maybeSingle();
  if (p) location.href = "feed.html"; else { phone = "+" + session.user.phone.replace(/^\+/, ""); show("step-profile"); }
})();

$("send").onclick = () => busy($("send"), async () => {
  phone = normalize($("phone").value);
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw new Error("We could not send the code. Check the number and try again.");
  show("step-code"); say("Code sent to " + phone);
});
$("back").onclick = () => show("step-phone");
$("verify").onclick = () => busy($("verify"), async () => {
  const { error } = await supabase.auth.verifyOtp({ phone, token: $("code").value.trim(), type: "sms" });
  if (error) throw new Error("That code is not correct or has expired.");
  const { data: { user } } = await supabase.auth.getUser();
  const { data: p } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (p) location.href = "feed.html"; else show("step-profile");
});
$("loc").onclick = () => {
  navigator.geolocation.getCurrentPosition(
    (pos) => { coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }; $("locnote").textContent = "Location saved (approximate)."; },
    () => say("We could not get your location. You can still sign up.", true)
  );
};
$("save").onclick = () => busy($("save"), async () => {
  const name = $("name").value.trim(), bg = $("bg").value;
  if (!name || !bg) throw new Error("Please enter your name and blood group.");
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("profiles").insert({
    id: user.id, full_name: name, blood_group: bg, area: $("area").value.trim() || null,
    is_donor: $("donor").checked, lat: coords?.lat ?? null, lng: coords?.lng ?? null,
  });
  if (error) throw new Error("We could not save your profile. Please try again.");
  await supabase.from("contacts").insert({ user_id: user.id, phone });
  say("Welcome to Blood Bridge!"); setTimeout(() => (location.href = "feed.html"), 1000);
});
