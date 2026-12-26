import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";
import { postSocial } from "../components/postSocial.js";
import { composer } from "../components/composer.js";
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
    <div class="who"><label class="face" title="Change photo"><span data-raw></span><input type="file" accept="image/*" data-photo="avatar" hidden></label>
      <div><h1 data-raw></h1><p class="nick" data-raw></p></div></div>
    <p class="body headline"></p><p class="body bio"></p>
    <div class="journey"></div>
    <div class="tabs"><button data-tab="dash" class="main-action">Dashboard</button><button data-tab="edit">Edit profile</button></div>
    <div class="write"></div>
    <div class="tabs"><button data-tab="posts">All posts</button><button data-tab="stories">My stories</button><button data-tab="about">About</button><button data-tab="blood">Blood</button><button data-tab="bin">Bin</button></div>
    <div class="content"></div>`;
  const content = main.querySelector(".content");
  let data = {};

  async function photo(kind) {
    const { data: link } = await supabase.storage.from("photos").createSignedUrl(`${user.id}/${kind}.jpg`, 3600);
    if (!link || !main.isConnected) return;
    const target = main.querySelector(kind === "cover" ? ".cover" : ".face");
    target.style.backgroundImage = `url("${link.signedUrl}&t=${Date.now()}")`;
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

  function about(box) {
    const rows = [["Work", data.work], ["Education", data.education], ["Website", data.website], ["Area", data.area]].filter((r) => r[1]);
    box.innerHTML = `<div class="card"><p><small>Only you can see this section.</small></p>${rows.map(([label, v]) =>
      `<p><strong>${label}</strong><br><span class="body">${esc(v)}</span></p>`).join("") || "<p>Add your details in Edit profile.</p>"}</div>`;
  }

  async function posts(box, tab) {
    const { data: all, error } = await supabase.rpc("my_posts");
    if (error) { box.textContent = "Could not load."; return; }
    const rows = all.filter((p) => tab === "bin" ? p.binned : !p.binned && p.kind === (tab === "stories" ? "story" : "post"))
      .map((p) => ({ ...p, mine: true }));
    box.innerHTML = (tab === "bin" ? "<p>Posts here are deleted after 30 days.</p>" : "") + (rows.map((p) => `<article class="card">
      ${p.pinned && tab !== "bin" ? "<p><small>📌 Pinned</small></p>" : ""}
      <p class="body" ${tab === "bin" ? "" : `data-id="${p.id}"`}>${esc(p.body)}</p>
      ${tab === "bin" ? `<button data-restore="${p.id}">Restore</button>` : `<small data-raw>👁 ${p.views}</small>`}</article>`).join("")
      || `<p class="empty">Nothing here yet.</p>`);
    box.onclick = async (e) => {
      const id = e.target.dataset.restore;
      if (!id) return;
      await supabase.from("posts").update({ binned_at: null }).eq("id", id);
      show(tab);
    };
    if (tab === "posts") {
      const { data: shared } = await supabase.rpc("my_shared");
      if (shared?.length) box.insertAdjacentHTML("beforeend", `<h2>Shared from others</h2>` + shared.map((p) =>
        `<article class="card"><p class="body" data-id="${p.id}">${esc(p.body)}</p></article>`).join(""));
      rows.push(...(shared ?? []).map((p) => ({ ...p, mine: false })));
    }
    if (rows.length && tab !== "bin") postSocial(box, rows);
  }

  async function stats(box) {
    const [all, reach] = await Promise.all([supabase.rpc("my_posts"), supabase.rpc("my_reach")]);
    const r = reach.data?.[0] ?? {};
    box.innerHTML = `<p><small>Only you can see these numbers.</small></p><div class="stats">${[["My posts", all.data?.filter((p) => !p.binned).length], ["Post views", r.views], ["People reached", r.people], ["Donations", data.donation_count]]
      .map(([label, n]) => `<div class="card"><strong data-raw>${n ?? "–"}</strong><span>${label}</span></div>`).join("")}</div>`;
  }

  async function show(tab) {
    main.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
    const box = document.createElement("div");
    content.replaceChildren(box);
    if (tab === "blood") return dashboard(box, user);
    if (tab === "edit") return profile(box, user);
    if (tab === "about") return about(box);
    if (tab === "dash") return stats(box);
    return posts(box, tab);
  }
  main.querySelectorAll(".tabs").forEach((t) => (t.onclick = (e) => e.target.dataset.tab && show(e.target.dataset.tab)));
  composer(main.querySelector(".write"), (tab) => show(tab));

  data = (await supabase.from("profiles").select("*").eq("id", user.id).single()).data ?? {};
  const name = data.full_name || "Member";
  main.querySelector("h1").textContent = name;
  main.querySelector(".nick").textContent = data.nickname ? `(${data.nickname})` : "";
  main.querySelector(".headline").textContent = data.headline ?? "";
  main.querySelector(".bio").textContent = data.bio ?? "";
  main.querySelector(".face span").textContent = [...name][0].toUpperCase();
  main.querySelector(".journey").innerHTML = `<div class="card"><strong>🩸 <span data-raw>${esc(data.blood_group)}</span></strong>
    <span>Donations: <b data-raw>${data.donation_count ?? 0}</b></span>${data.donor_verified ? "<span>✔ Approved donor</span>" : ""}</div>`;
  photo("avatar");
  photo("cover");
  show(start);
}
