import { supabase } from "../services/supabase.js";
import { fillAreas } from "../services/areas.js";
import { esc } from "../components/requestCard.js";

export async function people(main) {
  main.innerHTML = `
    <h1>People I registered</h1>
    <div id="people">Loading…</div>
    <h2 id="title">Register a person</h2>
    <form>
      <label>Name<input name="name" minlength="2" maxlength="100" required></label>
      <label>Phone (if any)<input name="phone" type="tel" maxlength="20"></label>
      <label>Area<select name="area" required></select></label>
      <label class="check"><input type="checkbox" name="consent" required>I explained what is stored and this person agreed</label>
      <button>Save</button>
      <p role="status"></p>
    </form>`;
  const form = main.querySelector("form");
  const el = form.elements;
  const list = main.querySelector("#people");
  let rows = [];
  let editing = null;
  await fillAreas(el.area);

  async function load() {
    const [found, tests] = await Promise.all([supabase.from("people").select("*").order("name"), supabase.rpc("my_tests")]);
    if (found.error || tests.error) { list.textContent = "Could not load. Please reload."; return; }
    rows = found.data;
    list.innerHTML = rows.map((p) => {
      const open = tests.data.find((t) => t.person_id === p.id && t.status === "requested");
      return `<article class="card">
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.area)} · ${esc(p.blood_group)} · ${esc(p.phone || "no phone")}</p>
        <p><small>Consent recorded ${new Date(p.consent_at).toLocaleDateString()}</small></p>
        ${open ? `<p>Blood test requested</p><button data-cancel="${open.id}">Cancel test</button>`
          : p.blood_group === "Not tested" ? `<button data-test="${p.id}">Request blood test</button>` : ""}
        <button data-edit="${p.id}">Edit</button> <button data-remove="${p.id}">Remove</button>
      </article>`;
    }).join("") || `<p class="empty">You have not registered anyone.</p>`;
  }

  list.onclick = async (e) => {
    const { test, cancel, edit, remove } = e.target.dataset;
    if (edit) {
      const p = rows.find((r) => r.id === edit);
      editing = edit;
      el.name.value = p.name; el.phone.value = p.phone ?? ""; el.area.value = p.area ?? "";
      el.consent.checked = true; el.consent.disabled = true;
      main.querySelector("#title").textContent = "Edit details";
      form.scrollIntoView();
      return;
    }
    let result;
    if (test) result = await supabase.rpc("request_test", { person: test });
    else if (cancel) result = await supabase.rpc("cancel_test", { test: cancel });
    else if (remove) {
      if (!confirm("Remove this person? Their open requests will be cancelled.")) return;
      result = await supabase.from("people").delete().eq("id", remove);
    } else return;
    if (result.error) alert(result.error.message);
    load();
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const values = { name: el.name.value.trim(), phone: el.phone.value.trim() || null, area: el.area.value };
    const { error } = editing
      ? await supabase.from("people").update(values).eq("id", editing)
      : await supabase.from("people").insert({ ...values, consent: el.consent.checked });
    form.querySelector("[role=status]").textContent = error ? "Could not save." : "Saved.";
    if (error) return;
    editing = null; form.reset(); el.consent.disabled = false;
    main.querySelector("#title").textContent = "Register a person";
    load();
  };
  load();
}
