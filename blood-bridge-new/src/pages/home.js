export function home(main, session) {
  main.innerHTML = `
    <h1>Blood Bridge</h1>
    <p>Connecting blood donors and patients in Cox's Bazar.</p>
    <div class="actions">
      <a class="btn" href="#${session ? "request" : "login"}">Request blood</a>
      <a class="btn outline" href="#${session ? "profile" : "signup"}">Become a donor</a>
    </div>
    <section aria-labelledby="urgent">
      <h2 id="urgent">Verified urgent requests</h2>
      <p class="empty">No urgent requests right now. Thank you for checking.</p>
    </section>`;
}
