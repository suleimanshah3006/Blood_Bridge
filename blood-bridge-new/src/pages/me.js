import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";
import { postSocial } from "../components/postSocial.js";
import { profile } from "./profile.js";
import { dashboard } from "./dashboard.js";

// Shrinks the picture and removes hidden details such as location before upload.
async function shrink(file, width) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, width / image.width);
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width * scale, height: image.height * scale });
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.8));
}

export async function me(main, user, start = "posts") {
  main.innerHTML = `
    <div class="cover"><label class="pick">Change cover<input type="file" accept="image/*" data-photo="cover" hidden></label></div>
    <div class="who"><label class="face" title="Change photo"><span data-raw></span><input type="file" accept="image/*" data-photo="avatar" hidden></label><h1 data-raw></h1></div>
    <p><small>Tap a picture to change it. Only you can see your photos for now.</small></p>
    <div class="stats"></div>
    <div class="tabs"><button data-tab="posts">My posts</button><button data-tab="stories">My stories</button><button data-tab="blood">Blood</button><button data-tab="edit">Edit profile</button></div>
    <div class="content"></div>`;
  const content = main.querySelector(".content");

  async function photo(kind) {
    const { data } = await supabase.storage.from("photos").createSignedUrl(`${user.id}/${kind}.jpg`, 3600);
    if (!data || !main.isConnected) return;
    const target = main.querySelector(kind === "cover" ? ".cover" : ".face");
    target.style.backgroundImage = `url("${data.signedUrl}&t=${Date.now()}")`;
    if (kind === "avatar") target.querySelector("span").textContent = "";
  }
  main.querySelectorAll("[data-photo]").forEach((input) => (input.onchange = async () => {
    const kind = input.dataset.photo;
    try {
      const blob = await shrink(input.files[0], kind === "cover" ? 1200 : 400);
      const { error } = await supabase.storage.from("photos").upload(`${user.id}/${kind}.jpg`, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      photo(kind);
    } catch { alert("Could not upload this picture."); }
  }));

  async function show(tab) {
    main.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
    const box = document.createElement("div");
    content.replaceChildren(box);
    if (tab === "blood") return dashboard(box, user);
    if (tab === "edit") return profile(box, user);
    const { data, error } = await supabase.rpc("my_posts");
    if (error) { box.textContent = "Could not load."; return; }
    const rows = data.filter((p) => p.kind === (tab === "stories" ? "story" : "post")).map((p) => ({ ...p, mine: true }));
    box.innerHTML = rows.map((p) => `<article class="card">
      <p><small>${new Date(p.created_at).toLocaleDateString()}${p.kind === "story" && !p.approved ? " · waiting for approval" : ""}</small></p>
      <p class="body">${esc(p.body)}</p><p><small>👁 ${p.views}</small> <button data-id="${p.id}">Delete</button></p></article>`).join("")
      || `<p class="empty">Nothing here yet.</p>`;
    box.onclick = async (e) => {
      const id = e.target.dataset.id;
      if (!id || !confirm("Delete this post?")) return;
      await supabase.from("posts").delete().eq("id", id);
      show(tab);
    };
    if (rows.length) postSocial(box, rows);
  }
  main.querySelector(".tabs").onclick = (e) => e.target.dataset.tab && show(e.target.dataset.tab);
  show(start);
  photo("avatar");
  photo("cover");

  const [who, posts, reach] = await Promise.all([
    supabase.from("profiles").select("full_name, donation_count").eq("id", user.id).single(),
    supabase.rpc("my_posts"), supabase.rpc("my_reach"),
  ]);
  const name = who.data?.full_name || "Member";
  main.querySelector("h1").textContent = name;
  const face = main.querySelector(".face");
  if (!face.style.backgroundImage) face.querySelector("span").textContent = [...name][0].toUpperCase();
  const r = reach.data?.[0] ?? {};
  main.querySelector(".stats").innerHTML = [["My posts", posts.data?.length], ["Post views", r.views], ["People reached", r.people], ["Donations", who.data?.donation_count]]
    .map(([label, n]) => `<div class="card"><strong data-raw>${n ?? "–"}</strong><span>${label}</span></div>`).join("");
}
