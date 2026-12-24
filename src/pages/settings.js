import { supabase } from "../services/supabase.js";
import { shell, requireSession, esc } from "../components/layout.js";

const user = await requireSession();
if (user) {
  const { content } = shell("settings", false);
  const { data: p } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  content.innerHTML = `<h1>Settings</h1><form id="f" class="card col">
    <label for="name">Full name</label><input id="name" value="${esc(p?.full_name)}">
    <label for="area">Area</label><input id="area" value="${esc(p?.area)}">
    <label class="check"><input type="checkbox" id="donor" ${p?.is_donor ? "checked" : ""}> I am willing to donate blood</label>
    <label class="check"><input type="checkbox" id="avail" ${p?.available ? "checked" : ""}> I am available to donate now</label>
    <button class="btn" type="submit">Save changes</button><p id="m" class="note"></p></form>
    <button class="btn ghost" id="out">Sign out</button>`;
  document.getElementById("f").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from("profiles").update({
      full_name: document.getElementById("name").value.trim(), area: document.getElementById("area").value.trim() || null,
      is_donor: document.getElementById("donor").checked, available: document.getElementById("avail").checked,
    }).eq("id", user.id);
    document.getElementById("m").textContent = error ? "We could not save. Please try again." : "Saved.";
  };
  document.getElementById("out").onclick = async () => { await supabase.auth.signOut(); location.href = "index.html"; };
}
