import { addVideo, uploadVideo } from "./video.js";
import { supabase } from "../services/supabase.js";

export function composer(box, onPosted) {
  box.innerHTML = `<div class="card composer"><button>What's on your mind?</button></div>
    <form hidden>
      <p class="notice">Do not post phone numbers or medical papers.</p>
      <label>Write something<textarea name="body" minlength="3" maxlength="1000" rows="3" required></textarea></label>
      <label class="check"><input type="checkbox" name="story">This is a success story (an admin checks it first)</label>
      <label class="check"><input type="checkbox" name="consent">The patient agreed to share this story</label>
      <label class="check"><input type="checkbox" name="allow" checked>Let others save and share this</label>
      <button>Post</button><p role="status"></p>
    </form>`;
  const form = box.querySelector("form");
  const el = form.elements;
  addVideo(form, box.querySelector(".composer"));
  box.querySelector(".composer button").onclick = () => { form.hidden = !form.hidden; el.body.focus(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = el.body.value.trim();
    const status = form.querySelector("[role=status]");
    if (el.story.checked && !el.consent.checked) { status.textContent = "Get the patient's consent first."; return; }
    if (/(\d[\s\-]?){9,}/.test(body) && !confirm("This looks like a phone or ID number. Post anyway?")) return;
    let video;
    status.textContent = "Please wait…";
    try { video = await uploadVideo(form); } catch (err) { status.textContent = err.message; return; }
    const { error } = await supabase.from("posts").insert({ ...video, body, kind: el.story.checked ? "story" : "post", consent: el.story.checked, allow_save: el.allow.checked });
    status.textContent = error ? "Could not post." : "Posted.";
    if (error) return;
    const kind = el.story.checked ? "stories" : "posts";
    form.reset(); form.hidden = true;
    onPosted(kind);
  };
}
