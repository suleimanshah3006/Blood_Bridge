export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const requestCard = (r, extra = "") => `
  <article class="card">
    <h3>${esc(r.blood_group)} · ${esc(r.units)} unit(s)</h3>
    <p>${esc(r.hospital)}, ${esc(r.area)}</p>
    <p>Needed by ${esc(new Date(r.needed_by).toLocaleString())}</p>
    ${extra}
  </article>`;
