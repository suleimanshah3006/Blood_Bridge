import { supabase } from "../services/supabase.js";

const MAX = 20 * 1024 * 1024;

// Adds a video picker to a post form, and a Video button to the box that opens it.
export function addVideo(form, box) {
  if (!form.elements.video) {
    form.querySelector("button").insertAdjacentHTML("beforebegin", `
      <label>Video (up to 20 MB)<input name="video" type="file" accept="video/mp4,video/webm,video/quicktime"></label>
      <label class="check"><input type="checkbox" name="video_ok">Everyone in this video agreed to be shown</label>`);
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "video-button";
  button.textContent = "🎥 Video";
  button.onclick = () => {
    form.hidden = false;
    form.parentElement.querySelectorAll(".notice").forEach((n) => (n.hidden = false));
    form.elements.video.click();
  };
  box.append(button);
}

export async function uploadVideo(form) {
  const file = form.elements.video?.files[0];
  if (!file) return {};
  if (file.size > MAX) throw new Error("The video is larger than 20 MB.");
  if (!form.elements.video_ok.checked) throw new Error("Confirm that everyone in the video agreed.");
  const { data } = await supabase.auth.getSession();
  const path = `${data.session.user.id}/${crypto.randomUUID()}`;
  const { error } = await supabase.storage.from("videos").upload(path, file, { contentType: file.type });
  if (error) throw new Error("Could not upload the video.");
  return { video: path };
}

export async function showVideos(list, posts) {
  const { data } = await supabase.rpc("post_videos", { ids: posts.map((p) => p.id) });
  for (const row of data ?? []) {
    const card = list.querySelector(`[data-id="${row.id}"]`)?.closest("article");
    const { data: link } = await supabase.storage.from("videos").createSignedUrl(row.video, 3600);
    if (!card || !link) continue;
    const video = Object.assign(document.createElement("video"), { src: `${link.signedUrl}#t=0.1`, controls: true, preload: "metadata", playsInline: true });
    (card.querySelector(".body") ?? card.querySelector(".bar-row")).after(video);
  }
}
