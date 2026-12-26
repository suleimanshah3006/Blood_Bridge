import { supabase } from "../services/supabase.js";
import { appSettings } from "../components/appSettings.js";
import { turnPushOff } from "../services/push.js";
import { getTheme, setTheme } from "../services/theme.js";

const CHOICES = { notify_matches: "Alerts when someone needs my blood", notify_accepted: "Alerts when a donor accepts my request", remind: "Remind me when I may be eligible to donate" };

export async function settings(main, user) {
  main.innerHTML = `
    <h1>Settings</h1>
    <label>Appearance<select id="theme">
      <option value="system">Follow my phone</option><option value="light">Light</option><option value="dark">Dark</option>
    </select></label>
    <h2>Notifications</h2>
    <form id="alerts">Loading…</form>
    <div id="app-settings"></div>
    <h2>Delete my account</h2>
    <p>This removes your profile, requests, posts and donation history. It cannot be undone.</p>
    <button id="delete">Delete my account</button>`;

  appSettings(main.querySelector("#app-settings"));

  const theme = main.querySelector("#theme");
  theme.value = getTheme();
  theme.onchange = () => setTheme(theme.value);

  main.querySelector("#delete").onclick = async () => {
    if (prompt("This cannot be undone. Type DELETE to confirm.") !== "DELETE") return;
    // Photos are stored separately, so remove them first.
    await supabase.storage.from("photos").remove([`${user.id}/avatar.jpg`, `${user.id}/cover.jpg`]);
    const videos = (await supabase.storage.from("videos").list(user.id, { limit: 1000 })).data ?? [];
    if (videos.length) await supabase.storage.from("videos").remove(videos.map((v) => `${user.id}/${v.name}`));
    const { error } = await supabase.rpc("delete_my_account");
    if (error) { alert(error.message); return; }
    await turnPushOff().catch(() => {});
    await supabase.auth.signOut({ scope: "local" });
    location.hash = "";
    alert("Your account was deleted.");
  };

  const form = main.querySelector("#alerts");
  const { data, error } = await supabase.from("profiles").select(Object.keys(CHOICES).join(",")).eq("id", user.id).single();
  if (error) { form.textContent = "Could not load your choices."; return; }
  form.innerHTML = Object.entries(CHOICES).map(([k, t]) =>
    `<label class="check"><input type="checkbox" name="${k}" ${data[k] ? "checked" : ""}>${t}</label>`).join("") +
    `<button>Save</button><p role="status"></p>`;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries(Object.keys(CHOICES).map((k) => [k, form.elements[k].checked]));
    const { error } = await supabase.from("profiles").update(changes).eq("id", user.id);
    form.querySelector("[role=status]").textContent = error ? "Could not save." : "Saved.";
  };
}
