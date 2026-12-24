import { supabase } from "../services/supabase.js";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function ago(d) {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  return h < 24 ? h + " h ago" : Math.round(h / 24) + " d ago";
}

export async function requireSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { location.href = "signup.html"; return null; }
  return session.user;
}

const LINKS = [
  ["feed", "Home", "feed.html"],
  ["profile", "My profile", "profile.html"],
  ["stories", "Success stories", "stories.html"],
  ["saved", "Saved posts", "saved.html"],
  ["request", "Post a request", "request.html"],
  ["settings", "Settings", "settings.html"],
];

export function shell(active, withSide) {
  document.body.insertAdjacentHTML("afterbegin", `
    <header class="bar">
      <button id="menuBtn" class="icon" aria-label="Open menu" aria-expanded="false">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <a class="brandlink" href="feed.html"><span class="logo" aria-hidden="true">B</span>Blood Bridge</a>
    </header>
    <div id="scrim" class="scrim" hidden></div>
    <nav id="drawer" class="drawer" aria-label="Main menu">
      ${LINKS.map(([k, t, h]) => `<a href="${h}" class="${k === active ? "on" : ""}">${t}</a>`).join("")}
      <button id="signout" class="out">Sign out</button>
    </nav>
    <main class="layout ${withSide ? "two" : ""}">
      <section id="content"></section>
      ${withSide ? '<aside id="side"></aside>' : ""}
    </main>`);
  const drawer = document.getElementById("drawer"), scrim = document.getElementById("scrim"), btn = document.getElementById("menuBtn");
  const toggle = (open) => { drawer.classList.toggle("open", open); scrim.hidden = !open; btn.setAttribute("aria-expanded", open); };
  btn.onclick = () => toggle(!drawer.classList.contains("open"));
  scrim.onclick = () => toggle(false);
  document.addEventListener("keydown", (e) => e.key === "Escape" && toggle(false));
  document.getElementById("signout").onclick = async () => { await supabase.auth.signOut(); location.href = "index.html"; };
  return { content: document.getElementById("content"), side: document.getElementById("side") };
}
