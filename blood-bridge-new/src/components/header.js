export const header = (session) => `
  <header class="bar">
    <a class="brand" href="#"><span class="logo" aria-hidden="true">B</span>Blood Bridge</a>
    <nav>${session
      ? '<a href="#profile">Profile</a><button id="logout">Log out</button>'
      : '<a href="#login">Log in</a><a href="#signup">Sign up</a>'}</nav>
  </header>`;
