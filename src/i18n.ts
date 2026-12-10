import { english } from "./en";

export type Language = "zh-CN" | "en";

const storageKey = "flow-language";
let language: Language = "zh-CN";

export function isLanguage(value: string | null): value is Language {
  return value === "zh-CN" || value === "en";
}

export function initialLanguage(): Language {
  const requested = new URLSearchParams(window.location.search).get("lang");
  if (isLanguage(requested)) return requested;
  if (document.documentElement.lang === "en") return "en";
  try {
    const saved = localStorage.getItem(storageKey);
    if (isLanguage(saved)) return saved;
  } catch {
    // A browser can block local preferences.
  }
  return /^en(?:-|$)/i.test(navigator.language) ? "en" : "zh-CN";
}

export function setLanguage(next: Language, remember = false) {
  language = next;
  document.documentElement.lang = next;
  document.title = t("OwlOffice Flow 在线流程图编辑器 · Visio VSDX");
  if (!remember) return;
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    // The current page can still change language.
  }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", next);
  window.history.replaceState(null, "", url);
}

export function t(source: string, values?: Record<string, number | string>) {
  const message = language === "en" && Object.hasOwn(english, source) ? english[source] : source;
  return values ? message.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token)) : message;
}

export function matchesTranslation(source: string, query: string) {
  return source.toLowerCase().includes(query) ||
    (Object.hasOwn(english, source) && english[source].toLowerCase().includes(query));
}

// Bind the static UI once, before any drawing text or file name is rendered into it.
export function bindTranslations(root: HTMLElement) {
  const updates: (() => void)[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const target = node;
    const original = node.nodeValue ?? "";
    const source = original.trim();
    if (Object.hasOwn(english, source)) {
      updates.push(() => { target.nodeValue = original.replace(source, () => t(source)); });
    }
  }
  for (const element of root.querySelectorAll("[title], [aria-label], [placeholder], [label]")) {
    for (const attribute of ["title", "aria-label", "placeholder", "label"]) {
      const source = element.getAttribute(attribute);
      if (source && Object.hasOwn(english, source)) updates.push(() => element.setAttribute(attribute, t(source)));
    }
  }
  return () => { for (const update of updates) update(); };
}
