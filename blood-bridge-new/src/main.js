import "./styles/app.css";
import { supabase } from "./services/supabase.js";
import { header, updateBell, wireMenu } from "./components/header.js";
import { home } from "./pages/home.js";
import { auth } from "./pages/auth.js";
import { request } from "./pages/request.js";
import { matches } from "./pages/matches.js";
import { alerts } from "./pages/alerts.js";
import { news } from "./pages/news.js";
import { feed } from "./pages/feed.js";
import { settings } from "./pages/settings.js";
import { setTheme, getTheme } from "./services/theme.js";
import { people } from "./pages/people.js";
import { turnPushOff } from "./services/push.js";
import { startLanguage } from "./services/i18n.js";
import { audioButton } from "./components/audioButton.js";
import { legal } from "./pages/legal.js";
import { blood } from "./pages/blood.js";
import { bottomBar } from "./components/bottomBar.js";
import { messages, chat } from "./pages/messages.js";
import { me } from "./pages/me.js";
import { post } from "./pages/post.js";
import { team } from "./pages/team.js";

const app = document.querySelector("#app");

async function render() {
  if (!app.firstChild) app.innerHTML = '<p class="empty">Loading…</p>';
  try {
    await show();
  } catch {
    app.innerHTML = '<p class="empty">The connection is slow or lost.</p><button id="retry">Try again</button>';
    app.querySelector("#retry").onclick = () => location.reload();
  }
}

async function show() {
  const route = location.hash.slice(1);
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  const role = session ? (await supabase.rpc("my_role")).data : null;
  app.innerHTML = header(session, role) + "<main></main>" + bottomBar(session, route);
  const main = app.querySelector("main");

  wireMenu(app);
  audioButton(main, route);
  const logout = app.querySelector("#logout");
  if (logout) logout.onclick = async () => {
    await turnPushOff().catch(() => {});
    await supabase.auth.signOut();
    location.hash = "";
    render();
  };

  if (session) updateBell();

  if (["signup", "login", "forgot", "reset", "profile", "news"].includes(route) && !supabase) {
    main.textContent = "Supabase is not connected yet.";
  } else if (route === "profile") {
    session ? me(main, session.user) : (location.hash = "login");
  } else if (route === "request") {
    session ? request(main, session.user, role) : (location.hash = "login");
  } else if (route === "alerts") {
    session ? alerts(main, session.user) : (location.hash = "login");
  } else if (route === "dashboard") {
    session ? me(main, session.user, "blood") : (location.hash = "login");
  } else if (route === "matches") {
    session ? matches(main) : (location.hash = "login");
  } else if (route === "news") {
    news(main, role);
  } else if (["feed", "saved", "stories"].includes(route)) {
    session ? feed(main, role, route) : (location.hash = "login");
  } else if (route === "settings") {
    session ? settings(main, session.user) : (location.hash = "login");
  } else if (route === "people") {
    role === "volunteer" ? people(main) : (location.hash = "");
  } else if (route === "privacy" || route === "terms") {
    legal(main, route);
  } else if (route === "blood") {
    blood(main, session);
  } else if (route === "messages") {
    session ? messages(main) : (location.hash = "login");
  } else if (route.startsWith("chat-")) {
    session ? chat(main, route.slice(5)) : (location.hash = "login");
  } else if (route.startsWith("post-")) {
    session ? post(main, route.slice(5)) : (location.hash = "login");
  } else if (route === "team") {
    role === "medical" || role === "admin" ? team(main, role) : (location.hash = "");
  } else if (["signup", "login", "forgot", "reset"].includes(route)) {
    auth(main, route, session);
  } else {
    home(main, session, role);
  }
}

setTheme(getTheme());
startLanguage();
window.addEventListener("hashchange", render);
setInterval(() => document.visibilityState === "visible" && updateBell(), 60000);
supabase?.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") setTimeout(() => (location.hash = "reset"));
});
render();
