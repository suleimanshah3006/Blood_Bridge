import { supabase } from "../services/supabase.js";

export const header = (session, role) => `
  <header class="bar">
    <a class="brand" href="#"><span class="logo" aria-hidden="true">B</span>Blood Bridge</a>
    <nav><a href="#news">News</a>${session
      ? `${role === "medical" || role === "admin" ? '<a href="#team">Team</a>' : ""}<a href="#alerts" aria-label="Notifications">🔔<span id="count-badge"></span></a><a href="#feed">Feed</a><a href="#dashboard">Dashboard</a><a href="#matches">Help</a><a href="#profile">Profile</a><button id="logout">Log out</button>`
      : '<a href="#login">Log in</a><a href="#signup">Sign up</a>'}</nav>
  </header>`;

export async function updateBell() {
  const count = document.querySelector("#count-badge");
  if (!count) return;
  const { data, error } = await supabase.rpc("my_notifications");
  if (error) return;
  const dash = await supabase.rpc("my_dashboard").maybeSingle();
  const unread = data.filter((n) => n.unread).length + (dash.data?.reminder_new ? 1 : 0);
  count.textContent = unread || "";
  count.parentElement.setAttribute("aria-label", `Notifications, ${unread} unread`);
}
