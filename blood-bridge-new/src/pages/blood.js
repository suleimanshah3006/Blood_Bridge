import { supabase } from "../services/supabase.js";
import { requestCard } from "../components/requestCard.js";
import { matches } from "./matches.js";

export async function blood(main, session) {
  main.innerHTML = `
    <div class="actions"><a class="btn" href="#${session ? "request" : "login"}">Request blood</a>
      <a class="btn outline" href="#${session ? "profile" : "signup"}">Become a donor</a></div>
    <div class="mine"></div>
    <h2>Verified urgent requests</h2><div class="all">Loading…</div>`;
  if (session) matches(main.querySelector(".mine"));
  const { data, error } = supabase ? await supabase.rpc("public_requests") : { data: [] };
  main.querySelector(".all").innerHTML = error ? `<p class="empty">Could not load requests. Please reload.</p>`
    : data.map((r) => requestCard(r)).join("") || `<p class="empty">No urgent requests right now. Thank you for checking.</p>`;
}
