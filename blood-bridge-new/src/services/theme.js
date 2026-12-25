export function getTheme() {
  try { return localStorage.getItem("theme") || "system"; } catch { return "system"; }
}
export function setTheme(theme) {
  try { localStorage.setItem("theme", theme); } catch { /* storage blocked */ }
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
