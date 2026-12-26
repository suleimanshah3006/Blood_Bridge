import { supabase } from "../services/supabase.js";
import { esc } from "../components/requestCard.js";

export async function news(main, role) {
  const admin = role === "admin";
  main.innerHTML = `
    <h1>News</h1>
    <div id="news">Loading…</div>
    ${admin ? `
    <h2>Add news</h2>
    <form id="item">
      <label>Title<input name="title" minlength="3" maxlength="150" required></label>
      <label>Short summary in our own words<textarea name="summary" minlength="10" maxlength="500" rows="4" required></textarea></label>
      <label>Approved source<select name="source" required></select></label>
      <label>Date<input name="published" type="date" required></label>
      <label>Link to the original<input name="link" type="url" maxlength="500" required></label>
      <button>Publish</button>
      <p role="status"></p>
    </form>
    <h2>Approved sources</h2>
    <div id="sources"></div>
    <form id="source">
      <label>Source name<input name="name" minlength="2" maxlength="80" required></label>
      <label>Website, like example.org<input name="domain" required></label>
      <label>RSS feed link (optional)<input name="feed_url" type="url" maxlength="500"></label>
      <button>Approve source</button>
      <p role="status"></p>
    </form>` : ""}`;

  async function load() {
    const { data, error } = await supabase.from("news").select("*")
      .order("published", { ascending: false }).order("created_at", { ascending: false }).limit(50);
    main.querySelector("#news").innerHTML = error ? "Could not load news." : data.map((n) => `
      <article class="card">
        <h3>${esc(n.title)}</h3>
        <p><small>${esc(n.source)} · ${new Date(n.published + "T00:00:00").toLocaleDateString()}</small></p>
        ${n.summary ? `<p>${esc(n.summary)}</p>` : ""}
        ${n.approved ? "" : `<p><strong>Draft</strong></p><button data-approve="${n.id}">Approve</button>`}
        <a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">Read the original</a>
        ${admin ? `<p><button data-id="${n.id}">Delete</button></p>` : ""}
      </article>`).join("") || `<p class="empty">No news yet.</p>`;
    if (!admin) return;
    const sources = (await supabase.from("news_sources").select("*").order("name")).data ?? [];
    const select = main.querySelector('[name="source"]');
    const chosen = select.value;
    select.innerHTML = '<option value="">Choose source</option>';
    sources.forEach((s) => select.add(new Option(s.name)));
    select.value = chosen;
    main.querySelector("#sources").innerHTML = sources.map((s) =>
      `<p>${esc(s.name)} (${esc(s.domain)}) ${s.feed_url ? `<button data-import="${esc(s.name)}">Import headlines</button> ` : ""}<button data-feed="${esc(s.name)}">Set feed link</button> <button data-source="${esc(s.name)}">Remove</button></p>`).join("") || "<p>None yet.</p>";
  }

  if (admin) {
    main.onclick = async (e) => {
      const { id, source, approve, feed, import: from } = e.target.dataset;
      if (approve) {
        const { error } = await supabase.from("news").update({ approved: true }).eq("id", approve);
        if (error) alert("Could not save.");
        return load();
      }
      if (feed) {
        const address = prompt("Paste the RSS feed link");
        if (!address) return;
        const { error } = await supabase.from("news_sources").update({ feed_url: address.trim() }).eq("name", feed);
        if (error) alert("The feed link must start with https://");
        return load();
      }
      if (from) {
        e.target.disabled = true;
        const { data, error } = await supabase.functions.invoke("import-feed", { body: { source: from } });
        e.target.disabled = false;
        alert(error ? "Could not import this feed." : `New drafts: ${data.added}`);
        return load();
      }
      if (!(id || source) || !confirm("Remove this?")) return;
      const { error } = id ? await supabase.from("news").delete().eq("id", id)
        : await supabase.from("news_sources").delete().eq("name", source);
      if (error) alert(id ? "Could not delete." : "Delete this source's news first.");
      load();
    };
    const submit = (selector, table, clean) => {
      const form = main.querySelector(selector);
      form.onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await supabase.from(table).insert(clean(Object.fromEntries(new FormData(form))));
        form.querySelector("[role=status]").textContent = error ? error.message : "Saved.";
        if (!error) { form.reset(); load(); }
      };
    };
    submit("#item", "news", (f) => ({ ...f, title: f.title.trim(), summary: f.summary.trim(), link: f.link.trim() }));
    submit("#source", "news_sources", (f) => ({ name: f.name.trim(),
      feed_url: f.feed_url.trim() || null,
      domain: f.domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "") }));
  }
  load();
}
