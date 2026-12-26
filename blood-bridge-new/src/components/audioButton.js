const CLIPS = { "": "welcome", signup: "signup", request: "request", profile: "donor", matches: "accept" };
let player = null;

// Shows a play button only if a recording exists. Nothing downloads until it is tapped, apart from a small check.
export async function audioButton(main, route) {
  player?.pause();
  const clip = CLIPS[route];
  if (!clip) return;
  for (const type of ["m4a", "mp3"]) {
    const url = `/audio/${clip}.${type}`;
    const found = await fetch(url, { method: "HEAD" }).catch(() => null);
    if (!found?.ok || (found.headers.get("content-type") ?? "").includes("text/html")) continue;
    if (!main.isConnected) return;
    const button = document.createElement("button");
    button.className = "listen";
    button.textContent = "▶ Listen in Rohingya";
    button.onclick = () => {
      if (player && !player.paused) { player.pause(); return; }
      player = new Audio(url);
      player.play().catch(() => alert("Could not play the recording."));
    };
    main.before(button);
    return;
  }
}
