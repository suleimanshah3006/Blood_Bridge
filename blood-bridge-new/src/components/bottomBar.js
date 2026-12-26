export function bottomBar(session, route) {
  const items = [["", "🏠", "Home"], ["blood", "🩸", "Blood"],
    ...(session ? [["dashboard", "📊", "Dashboard"], ["profile", "👤", "Profile"]] : [["login", "👤", "Log in"]])];
  return `<nav class="bottom">${items.map(([hash, icon, label]) =>
    `<a href="#${hash}" ${hash === route ? 'aria-current="page"' : ""}><span aria-hidden="true">${icon}</span><span>${label}</span></a>`).join("")}</nav>`;
}
