import "./styles/app.css";
import { supabase } from "./services/supabase.js";
import { header } from "./components/header.js";
import { home } from "./pages/home.js";
import { auth } from "./pages/auth.js";
import { profile } from "./pages/profile.js";

const app = document.querySelector("#app");

async function render() {
  const route = location.hash.slice(1);
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  app.innerHTML = header(session) + "<main></main>";
  const main = app.querySelector("main");

  const logout = app.querySelector("#logout");
  if (logout) logout.onclick = async () => {
    await supabase.auth.signOut();
    location.hash = "";
    render();
  };

  if (["signup", "login", "forgot", "reset", "profile"].includes(route) && !supabase) {
    main.textContent = "Supabase is not connected yet.";
  } else if (route === "profile") {
    session ? profile(main, session.user) : (location.hash = "login");
  } else if (route === "request") {
    main.innerHTML = `<h1>Request blood</h1><p>The request form is coming next. In an emergency, contact your nearest hospital.</p><p><a href="#">Back to home</a></p>`;
  } else if (["signup", "login", "forgot", "reset"].includes(route)) {
    auth(main, route, session);
  } else {
    home(main, session);
  }
}

window.addEventListener("hashchange", render);
supabase?.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") setTimeout(() => (location.hash = "reset"));
});
render();
