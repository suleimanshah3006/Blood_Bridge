import "../styles/app.css";
import { header } from "../components/header.js";

document.querySelector("#app").innerHTML = `
  ${header()}
  <main>
    <h1>Blood Bridge</h1>
    <p>Connecting blood donors and patients in Cox's Bazar.</p>
  </main>`;
