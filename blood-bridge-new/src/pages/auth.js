import { supabase } from "../services/supabase.js";

const email = `<label>Email<input name="email" type="email" autocomplete="email" required></label>`;
const password = (auto) => `<label>Password<input name="password" type="password" minlength="8" autocomplete="${auto}" required></label>`;

const VIEWS = {
  signup: ["Sign up", `<label>Name<input name="name" autocomplete="name" maxlength="100" required></label>${email}${password("new-password")}<label class="check"><input type="checkbox" name="agree" required>I am 18 or older and agree to the terms</label><a href="#terms">Terms</a><a href="#privacy">Privacy</a>`],
  login: ["Log in", email + password("current-password") + `<a href="#forgot">Forgot password?</a>`],
  forgot: ["Reset password", email],
  reset: ["New password", password("new-password")],
};

export function auth(main, view, session) {
  if (view === "reset" && !session) {
    main.innerHTML = `<p>This reset link is not valid. <a href="#forgot">Request a new one</a></p>`;
    return;
  }
  const [title, fields] = VIEWS[view];
  main.innerHTML = `<h1>${title}</h1><form>${fields}<button>${title}</button><p role="status"></p></form>`;
  const form = main.querySelector("form");
  const status = form.querySelector("[role=status]");

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const button = form.querySelector("button");
    button.disabled = true;
    status.textContent = "Please wait…";
    const home = location.origin + location.pathname;
    let result;
    if (view === "signup") {
      result = await supabase.auth.signUp({ email: f.email, password: f.password,
        options: { data: { full_name: f.name.trim() }, emailRedirectTo: home } });
    } else if (view === "login") {
      result = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
    } else if (view === "forgot") {
      result = await supabase.auth.resetPasswordForEmail(f.email, { redirectTo: home });
    } else {
      result = await supabase.auth.updateUser({ password: f.password });
    }
    button.disabled = false;
    if (result.error) status.textContent = result.error.message;
    else if (view === "forgot") status.textContent = "If that email has an account, a reset link is on its way.";
    else if (view === "signup" && !result.data.session) status.textContent = "Check your email to confirm your account.";
    else location.hash = "profile";
  };
}
