import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";

export async function messages(main) {
  main.innerHTML = `<h1>Messages</h1><div>Loading…</div>`;
  const { data, error } = await supabase.rpc("my_chats");
  main.lastElementChild.innerHTML = error ? "Could not load." : data.map((c) => `<a class="card chat" href="#chat-${c.person}">
    <strong data-raw>${esc(c.full_name || "Member")}</strong><span class="body">${esc(c.last_body.slice(0, 80))}</span>
    ${c.unread > 0 ? "<em>New</em>" : ""}</a>`).join("") || `<p class="empty">No messages yet. Tap Message on a post to start.</p>`;
}

export async function chat(main, person) {
  main.innerHTML = `<p><a href="#messages">← Messages</a> <button id="block">Block</button></p>
    <div class="thread">Loading…</div>
    <form><input name="words" maxlength="1000" required autocomplete="off" placeholder="Write a message"><button>Send</button></form>`;
  const thread = main.querySelector(".thread");
  const form = main.querySelector("form");
  async function load() {
    if (!thread.isConnected) return clearInterval(timer);
    const { data, error } = await supabase.rpc("chat_with", { person });
    if (!error) thread.innerHTML = [...data].reverse().map((m) => `<p class="msg body ${m.mine ? "mine" : ""}">${esc(m.body)}</p>`).join("");
  }
  const timer = setInterval(() => document.visibilityState === "visible" && load(), 10000);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.rpc("send_message", { words: form.elements.words.value, person });
    if (error) return alert(error.message);
    form.reset(); load();
  };
  main.querySelector("#block").onclick = async () => {
    if (!confirm("Block this person?")) return;
    await supabase.rpc("block_person", { person });
    location.hash = "messages";
  };
  load();
}
