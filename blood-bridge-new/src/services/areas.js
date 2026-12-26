import { supabase } from "./supabase.js";

export async function fillAreas(select, value = "") {
  const { data, error } = await supabase.from("areas").select("name").order("name");
  if (error) {
    select.innerHTML = '<option value="">Could not load areas. Tap to retry.</option>';
    select.addEventListener("pointerdown", () => fillAreas(select, value), { once: true });
    return;
  }
  select.innerHTML = '<option value="">Choose area</option>';
  (data ?? []).forEach(({ name }) => select.add(new Option(name)));
  select.value = value ?? "";
  if (select.selectedIndex < 0) select.value = "";
}
