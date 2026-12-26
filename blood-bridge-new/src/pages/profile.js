import { supabase } from "../services/supabase.js";

import { fillAreas } from "../services/areas.js";

import { testRequest } from "../components/testRequest.js";

const GROUPS = ["Not tested", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export async function profile(main, user) {
  main.textContent = "Loading…";
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (error) { main.textContent = "Could not load your profile. Please reload."; return; }

  main.innerHTML = `
    <h1>My profile</h1>
    <p>Donations: <strong id="count"></strong></p>
    <p id="approval"></p>
    <form>
      <label>Name<input name="full_name" maxlength="100" required></label>
      <label>Headline<input name="headline" maxlength="120"></label>
      <label>Work<input name="work" maxlength="200"></label>
      <label>Education<input name="education" maxlength="200"></label>
      <label>Website<input name="website" type="url" maxlength="200"></label>
      <label>Nickname<input name="nickname" maxlength="40"></label>
      <label>Bio<textarea name="bio" maxlength="300" rows="3"></textarea></label>
      <label>Phone<input name="phone" type="tel" maxlength="20"></label>
      <label>Blood group<select name="blood_group">${GROUPS.map((g) => `<option>${g}</option>`).join("")}</select></label>
      <label>Area<select name="area"></select></label>
      <label>Date of birth<input name="date_of_birth" type="date" min="1900-01-01"></label>
      <label>Weight (kg)<input name="weight_kg" type="number" min="20" max="300" step="0.1"></label>
      <label>Last donation date<input name="last_donation_date" type="date"></label>
      <label class="check"><input name="available" type="checkbox">Available to donate</label>
      <button>Save</button>
      <p role="status"></p>
    </form>
    <div id="test"></div>`;
  if (data.blood_group === "Not tested") testRequest(main.querySelector("#test"));

  main.querySelector("#count").textContent = data.donation_count;
  main.querySelector("#approval").textContent = data.donor_verified
    ? "You are an approved donor." : "The medical team must approve you before you get blood requests.";
  const form = main.querySelector("form");
  const el = form.elements;
  const FIELDS = ["full_name", "headline", "work", "education", "website", "nickname", "bio", "phone", "blood_group", "area", "date_of_birth", "weight_kg", "last_donation_date"];
  FIELDS.forEach((k) => (el[k].value = data[k] ?? ""));
  el.available.checked = data.available;
  await fillAreas(el.area, data.area);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries(FIELDS.map((k) => [k, el[k].value.trim() || null]));
    changes.full_name = changes.full_name ?? "";
    changes.available = el.available.checked;
    const status = form.querySelector("[role=status]");
    status.textContent = "Saving…";
    const { error } = await supabase.from("profiles").update(changes).eq("id", user.id);
    status.textContent = error ? (error.code === "P0001" ? error.message : "Could not save. Check your entries.") : "Saved.";
  };
}
