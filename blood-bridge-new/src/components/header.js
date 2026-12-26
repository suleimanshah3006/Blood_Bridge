import { supabase } from "../services/supabase.js";

const link = (hash, text) => `<a href="#${hash}">${text}</a>`;

import { lang, switchLanguage } from "../services/i18n.js";

export const header = (session, role) => `
  <header class="bar">
    <button class="icon" id="menu-open" aria-label="Open menu">☰</button>
    <a class="brand" href="#"><span class="logo" aria-hidden="true">B</span>Blood Bridge</a>
    <button class="icon lang" id="lang" data-raw>${lang === "bn" ? "English" : "বাংলা"}</button>
    ${session
      ? '<a class="bell" href="#messages" aria-label="Messages">💬<span id="chat-badge"></span></a><a class="bell" href="#alerts" aria-label="Notifications">🔔<span id="count-badge"></span></a>'
      : '<a class="bell" href="#login">Log in</a>'}
  </header>
  <dialog id="menu" aria-label="Menu">
    <button class="icon" id="menu-close" aria-label="Close menu">✕</button>
    <nav>
      ${link("", "Home")}
      ${session
        ? link("profile", "My profile") + link("dashboard", "Dashboard") + link("saved", "Saved") + link("stories", "Stories") +
          link("feed", "Feed") + link("messages", "Messages") + link("alerts", "Notifications") + link("news", "News") + link("matches", "Help as a donor") +
          (role === "volunteer" ? link("people", "People I registered") + link("request", "Request blood") : "") +
          (role === "medical" || role === "admin" ? link("team", "Team") : "") +
          link("settings", "Settings") + '<button id="logout">Logout</button>'
        : link("news", "News") + link("login", "Log in") + link("signup", "Sign up")}
      ${link("privacy", "Privacy") + link("terms", "Terms")}
    </nav>
  </dialog>`;

export function wireMenu(root) {
  const menu = root.querySelector("#menu");
  root.querySelector("#menu-open").onclick = () => menu.showModal();
  root.querySelector("#lang").onclick = switchLanguage;
  menu.onclick = (e) => {
    if (e.target === menu || e.target.closest("a, #menu-close")) menu.close();
  };
}

export async function updateBell() {
  supabase.rpc("my_chats").then(({ data }) => {
    const badge = document.querySelector("#chat-badge");
    const total = (data ?? []).reduce((n, c) => n + Number(c.unread), 0) || "";
    if (badge) badge.textContent = total;
    document.querySelectorAll(".n-chats").forEach((el) => (el.textContent = total));
  });
  const count = document.querySelector("#count-badge");
  if (!count) return;
  const { data, error } = await supabase.rpc("my_notifications");
  if (error) return;
  const dash = await supabase.rpc("my_dashboard").maybeSingle();
  const unread = data.filter((n) => n.unread).length + (dash.data?.reminder_new ? 1 : 0);
  count.textContent = unread || "";
  document.querySelectorAll(".n-alerts").forEach((el) => (el.textContent = unread || ""));
  count.parentElement.setAttribute("aria-label", `Notifications, ${unread} unread`);
}
