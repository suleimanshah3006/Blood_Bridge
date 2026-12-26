import { icon } from "./icons.js";

export function bottomBar(session, route) {
  const items = [["", "home", "Home"], ["blood", "blood", "Blood"],
    ...(session ? [["messages", "messages", "Messages", "n-chats"], ["alerts", "alerts", "Notifications", "n-alerts"], ["dashboard", "dashboard", "Dashboard"], ["profile", "profile", "Profile"]] : [["login", "profile", "Log in"]])];
  return `<nav class="bottom">${items.map(([hash, name, label, badge]) =>
    `<a href="#${hash}" ${hash === route ? 'aria-current="page"' : ""}><span aria-hidden="true">${icon(name)}${badge ? `<b class="badge ${badge}" data-raw></b>` : ""}</span><span>${label}</span></a>`).join("")}</nav>`;
}
