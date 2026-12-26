import { supabase } from "../services/supabase.js";

export async function testRequest(box) {
  const { data } = await supabase.rpc("my_tests");
  const open = data?.find((t) => !t.person_id && t.status === "requested");
  box.innerHTML = open ? "<p>Blood test requested.</p><button type='button'>Cancel test</button>"
    : "<p>Don't know your blood group?</p><button type='button'>Request a blood test</button>";
  box.querySelector("button").onclick = async () => {
    const { error } = open ? await supabase.rpc("cancel_test", { test: open.id }) : await supabase.rpc("request_test");
    if (error) alert(error.message);
    testRequest(box);
  };
}
