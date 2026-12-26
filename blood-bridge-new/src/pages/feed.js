import { supabase } from "../services/supabase.js";
import { uploadVideo } from "../components/video.js";
import { postSocial } from "../components/postSocial.js";
import { esc } from "../components/requestCard.js";

export async function feed(main, role, start = "feed") {
  const tabs = { feed: "Feed", stories: "Stories", saved: "Saved", blocked: "Blocked",
    ...(role === "admin" ? { review: "Review", reports: "Reports" } : {}) };
  let view = start;
  let posts = [];
  main.innerHTML = `
    <div class="tabs">${Object.entries(tabs).map(([k, t]) => `<button data-view="${k}">${t}</button>`).join("")}</div>
    <p class="notice">Do not post phone numbers or medical papers.</p>
    <form>
      <label>Write something<textarea name="body" minlength="3" maxlength="1000" rows="3" required></textarea></label>
      <label class="check"><input type="checkbox" name="story">This is a success story (an admin checks it first)</label>
      <label class="check"><input type="checkbox" name="consent">The patient agreed to share this story</label>
      <label class="check"><input type="checkbox" name="allow" checked>Let others save and share this</label>
      <button>Post</button>
      <p role="status"></p>
    </form>
    <div id="posts"></div>`;
  const form = main.querySelector("form");
  const status = form.querySelector("[role=status]");
  const list = main.querySelector("#posts");
  const safe = (text) => !/(\d[\s\-]?){9,}/.test(text) || confirm("This looks like a phone or ID number. Post anyway?");

  async function load() {
    main.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
    const asked = view;
    const { data, error } = await supabase.rpc(view === "blocked" ? "my_blocks" : "feed", view === "blocked" ? {} : { view });
    if (asked !== view) return;
    if (error) { list.textContent = "Could not load. Please reload."; return; }
    posts = data;
    list.innerHTML = data.map((p) => view === "blocked"
      ? `<article class="card"><p>${esc(p.full_name)}</p><button data-act="unblock" data-id="${p.user_id}">Unblock</button></article>`
      : `<article class="card">
          <p><strong>${esc(p.author || "Member")}</strong> <small>${new Date(p.created_at).toLocaleDateString()}${p.kind === "story" && !p.approved ? " · waiting for approval" : ""}</small></p>
          <p class="body">${esc(p.body)}</p>
          ${[["edit", "Edit", p.mine], ["delete", "Delete", p.mine || role === "admin"],
             ["report", "Report", !p.mine], ["block", "Block", !p.mine], ["approve", "Approve", view === "review"], ["dismiss", "Dismiss reports", view === "reports"]]
            .filter((b) => b[2]).map(([act, text]) => `<button data-act="${act}" data-id="${p.id}">${text}</button>`).join(" ")}
        </article>`).join("") || `<p class="empty">Nothing here yet.</p>`;
    if (view !== "blocked" && data.length) postSocial(list, data);
  }

  main.querySelector(".tabs").onclick = (e) => {
    if (!e.target.dataset.view) return;
    view = e.target.dataset.view;
    load();
  };

  list.onclick = async (e) => {
    const { act, id } = e.target.dataset;
    if (!act) return;
    const post = posts.find((p) => p.id === id);
    const table = (name) => supabase.from(name);
    let result;
    if (act === "edit") {
      const card = e.target.closest("article");
      card.innerHTML = `<textarea maxlength="1000" rows="4"></textarea><button data-act="update" data-id="${id}">Save changes</button>`;
      card.querySelector("textarea").value = post.body;
      return;
    }
    if (act === "update") {
      const body = e.target.closest("article").querySelector("textarea").value.trim();
      if (body.length < 3 || !safe(body)) return;
      result = await table("posts").update({ body }).eq("id", id);
    } else if (act === "delete") {
      if (!confirm("Delete this post?")) return;
      result = await table("posts").delete().eq("id", id);
    } else if (act === "save") {
      result = post.saved ? await table("saved").delete().eq("post_id", id) : await table("saved").insert({ post_id: id });
    } else if (act === "report") {
      if (!confirm("Report this post to the admin?")) return;
      result = await table("reports").insert({ post_id: id });
      if (!result.error || result.error.code === "23505") { alert("Reported. Thank you."); return; }
    } else if (act === "block") {
      if (!confirm("Block this person? You will not see each other's posts.")) return;
      result = await supabase.rpc("block_author", { post: id });
    } else if (act === "dismiss") {
      result = await supabase.rpc("dismiss_reports", { post: id });
    } else if (act === "unblock") {
      result = await supabase.rpc("unblock", { person: id });
    } else {
      result = await supabase.rpc("approve_story", { post: id });
    }
    if (result.error) alert("That did not work. Please try again.");
    load();
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = form.elements.body.value.trim();
    const story = form.elements.story.checked;
    if (story && !form.elements.consent.checked) { status.textContent = "Get the patient's consent first."; return; }
    if (!safe(body)) return;
    const button = form.querySelector("button");
    button.disabled = true;
    let video;
    status.textContent = "Please wait…";
    try { video = await uploadVideo(form); } catch (err) { status.textContent = err.message; button.disabled = false; return; }
    const { error } = await supabase.from("posts").insert({ ...video, body, kind: story ? "story" : "post", consent: story, allow_save: form.elements.allow.checked });
    button.disabled = false;
    status.textContent = error ? (error.code === "P0001" ? error.message : "Could not post.") : story ? "Sent for approval." : "Posted.";
    if (!error) { form.reset(); view = story ? "stories" : "feed"; load(); }
  };
  load();
}
