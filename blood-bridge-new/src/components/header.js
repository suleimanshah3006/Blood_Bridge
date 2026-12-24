export const header = (session, role) => `
  <header class="bar">
    <a class="brand" href="#"><span class="logo" aria-hidden="true">B</span>Blood Bridge</a>
    <nav>${session
      ? `${role === "medical" || role === "admin" ? '<a href="#team">Team</a>' : ""}<a href="#matches">Help</a><a href="#profile">Profile</a><button id="logout">Log out</button>`
      : '<a href="#login">Log in</a><a href="#signup">Sign up</a>'}</nav>
  </header>`;
