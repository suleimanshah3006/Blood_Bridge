import { supabase } from "./supabase.js";

export async function fillAreas(select, value = "") {
  const { data } = await supabase.from("areas").select("name").order("name");
  select.innerHTML = '<option value="">Choose area</option>';
  (data ?? []).forEach(({ name }) => select.add(new Option(name)));
  select.value = value ?? "";
  if (select.selectedIndex < 0) select.value = "";
}
