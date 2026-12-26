import { supabase } from "../services/supabase.js";
import { pushSupported, pushIsOn, turnPushOn, turnPushOff } from "../services/push.js";

let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; });

export async function appSettings(box) {
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const on = await pushIsOn();
  box.innerHTML = `
    <h2>Install the app</h2>
    ${installed ? "<p>The app is installed.</p>"
      : iphone ? "<p>On iPhone, open this site in Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</p>"
      : installPrompt ? '<button id="install">Install</button>' : "<p>Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>"}
    <h2>Phone alerts</h2>
    ${iphone && !installed ? "<p>On iPhone, first add the app to your home screen and open it from there.</p>"
      : !pushSupported() ? "<p>This browser does not support phone alerts. Alerts still appear inside the app.</p>"
      : on ? '<p>Phone alerts are on for this device.</p><button id="test">Send test alert</button> <button id="off">Turn off</button>'
      : '<button id="on">Turn on phone alerts</button>'}
    <p role="status"></p>`;
  const status = box.querySelector("[role=status]");
  const click = (id, action) => { const b = box.querySelector(id); if (b) b.onclick = action; };
  const run = async (action) => {
    try { await action(); appSettings(box); } catch (e) { status.textContent = e.message; }
  };
  click("#install", async () => { await installPrompt.prompt(); installPrompt = null; appSettings(box); });
  click("#on", () => run(turnPushOn));
  click("#off", () => run(turnPushOff));
  click("#test", async () => {
    status.textContent = "Sending…";
    const { data, error } = await supabase.functions.invoke("send-push", { body: { test: true } });
    status.textContent = error || !data?.sent ? "The test alert could not be sent." : "Test alert sent.";
  });
}
