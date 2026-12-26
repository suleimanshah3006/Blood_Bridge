import { text, patterns } from "../lang/bn.js";

function read() {
  try { return localStorage.getItem("lang") || (navigator.language.startsWith("bn") ? "bn" : "en"); } catch { return "en"; }
}
export const lang = read();

export function switchLanguage() {
  try { localStorage.setItem("lang", lang === "bn" ? "en" : "bn"); } catch { /* storage blocked */ }
  location.reload();
}

export function t(value) {
  const key = String(value).trim();
  if (lang !== "bn" || !key) return value;
  let found = Object.hasOwn(text, key) ? text[key] : null;
  const pattern = found === null && patterns.find(([re]) => re.test(key));
  if (pattern) found = key.replace(pattern[0], pattern[1]);
  return found === null ? value : String(value).replace(key, () => found);
}

const SKIP = "textarea, script, .body, [data-raw]";  // never translate what people wrote

function translate(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) return;
    const next = t(node.nodeValue);
    if (next === node.nodeValue) return;
    // Keep the English value of a list choice, because the database expects it.
    if (parent.tagName === "OPTION" && !parent.hasAttribute("value")) parent.setAttribute("value", parent.textContent);
    node.nodeValue = next;
  } else if (node.nodeType === Node.ELEMENT_NODE) {
    for (const name of ["aria-label", "placeholder"]) {
      const old = node.getAttribute(name);
      if (old && t(old) !== old) node.setAttribute(name, t(old));
    }
    node.childNodes.forEach(translate);
  }
}

export function startLanguage() {
  document.documentElement.lang = lang;
  if (lang !== "bn") return;
  for (const name of ["alert", "confirm", "prompt"]) {
    const original = window[name].bind(window);
    window[name] = (message, ...rest) => original(t(message), ...rest);
  }
  new MutationObserver((changes) => changes.forEach((c) =>
    c.type === "childList" ? c.addedNodes.forEach(translate) : translate(c.target)))
    .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-label"] });
  translate(document.body);
}
