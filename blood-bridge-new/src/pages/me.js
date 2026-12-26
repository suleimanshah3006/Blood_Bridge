import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";
import { postSocial } from "../components/postSocial.js";
import { profile } from "./profile.js";
import { composer } from "../components/composer.js";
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
    <div class="who"><label class="face" title="Change photo"><span data-raw></span><input type="file" accept="image/*" data-photo="avatar" hidden></label><div><h1 data-raw></h1><p class="nick" data-raw></p></div></div>
    <p class="body bio"></p>
    <div class="write"></div>
    <div class="tabs"><button data-tab="posts">My posts</button><button data-tab="stories">My stories</button><button data-tab="blood">Blood</button><button data-tab="dash">Dashboard</button><button data-tab="edit" class="end">Edit profile</button></div>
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
    if (tab === "dash") return stats(box);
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
    if (tab === "posts") {
      const { data: shared } = await supabase.rpc("my_shared");
      if (shared?.length) box.insertAdjacentHTML("beforeend", `<h2>Shared from others</h2>` + shared.map((p) =>
        `<article class="card"><p><strong data-raw>${esc(p.author || "Member")}</strong></p><p class="body" data-id="${p.id}">${esc(p.body)}</p></article>`).join(""));
      rows.push(...(shared ?? []).map((p) => ({ ...p, mine: false })));
    }
    if (rows.length) postSocial(box, rows);
  }
  main.querySelector(".tabs").onclick = (e) => e.target.dataset.tab && show(e.target.dataset.tab);
  show(start);
  photo("avatar");
  photo("cover");

  composer(main.querySelector(".write"), (tab) => show(tab));
  const { data } = await supabase.from("profiles").select("full_name, nickname, bio").eq("id", user.id).single();
  const name = data?.full_name || "Member";
  main.querySelector("h1").textContent = name;
  main.querySelector(".nick").textContent = data?.nickname ? `(${data.nickname})` : "";
  main.querySelector(".bio").textContent = data?.bio ?? "";
  const face = main.querySelector(".face");
  if (!face.style.backgroundImage) face.querySelector("span").textContent = [...name][0].toUpperCase();

  async function stats(box) {
    const [who, posts, reach] = await Promise.all([
      supabase.from("profiles").select("donation_count").eq("id", user.id).single(),
      supabase.rpc("my_posts"), supabase.rpc("my_reach"),
    ]);
    const r = reach.data?.[0] ?? {};
    box.innerHTML = `<div class="stats">${[["My posts", posts.data?.length], ["Post views", r.views], ["People reached", r.people], ["Donations", who.data?.donation_count]]
      .map(([label, n]) => `<div class="card"><strong data-raw>${n ?? "–"}</strong><span>${label}</span></div>`).join("")}</div>`;
  }
}
