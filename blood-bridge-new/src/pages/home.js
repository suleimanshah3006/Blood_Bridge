import { supabase } from "../services/supabase.js";
import { requestCard } from "../components/requestCard.js";

export async function home(main, session) {
  main.innerHTML = `
    <h1>Blood Bridge</h1>
    <p>Connecting blood donors and patients in Cox's Bazar.</p>
    <div class="actions">
      <a class="btn" href="#${session ? "request" : "login"}">Request blood</a>
      <a class="btn outline" href="#${session ? "profile" : "signup"}">Become a donor</a>
    </div>
    <section aria-labelledby="urgent">
      <h2 id="urgent">Verified urgent requests</h2>
      <div id="list"><p class="empty">Loading…</p></div>
    </section>`;
  const list = main.querySelector("#list");
  const { data, error } = supabase ? await supabase.rpc("public_requests") : { data: [] };
  list.innerHTML = error
    ? `<p class="empty">Could not load requests. Please reload.</p>`
    : data.length ? data.map((r) => requestCard(r)).join("")
    : `<p class="empty">No urgent requests right now. Thank you for checking.</p>`;
}
