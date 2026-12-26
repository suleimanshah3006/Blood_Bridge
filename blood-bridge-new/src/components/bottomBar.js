export function bottomBar(session, route) {
  const items = [["", "🏠", "Home"], ["blood", "🩸", "Blood"],
    ...(session ? [["messages", "💬", "Messages", "n-chats"], ["alerts", "🔔", "Notifications", "n-alerts"], ["dashboard", "📊", "Dashboard"], ["profile", "👤", "Profile"]] : [["login", "👤", "Log in"]])];
  return `<nav class="bottom">${items.map(([hash, icon, label, badge]) =>
    `<a href="#${hash}" ${hash === route ? 'aria-current="page"' : ""}><span aria-hidden="true">${icon}${badge ? `<b class="badge ${badge}" data-raw></b>` : ""}</span><span>${label}</span></a>`).join("")}</nav>`;
}
