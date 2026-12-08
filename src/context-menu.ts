import { t } from "./i18n";
import { clamp, type Point } from "./diagram";
import { icon, type Icon } from "./icons";

export interface MenuAction {
  action: string;
  label: string;
  icon: Icon;
  shortcut?: string;
  disabled?: boolean;
  children?: MenuAction[];
}

export function createContextMenu(anchor: HTMLElement, run: (action: string, point: Point) => void) {
  const menu = document.createElement("div");
  menu.className = "context-menu";
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  document.body.append(menu);
  let point: Point;

  function renderItem(item: MenuAction) {
    const trailing = item.children ? icon("chevron", 14) : item.shortcut ? `<kbd>${item.shortcut}</kbd>` : "";
    return `<button type="button" role="menuitem" tabindex="-1" data-command="${item.action}"
      ${item.action === "delete" ? 'class="menu-delete"' : ""} ${item.disabled ? "disabled" : ""}
      ${item.children ? 'aria-expanded="false"' : ""}>${icon(item.icon, 17)}<span>${t(item.label)}</span>${trailing}</button>`;
  }

  function close(restoreFocus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    if (restoreFocus) anchor.focus({ preventScroll: true });
  }

  function position() {
    const gap = 8;
    menu.style.left = `${clamp(point.x, gap, window.innerWidth - menu.offsetWidth - gap)}px`;
    menu.style.top = `${clamp(point.y, gap, window.innerHeight - menu.offsetHeight - gap)}px`;
  }

  function show(groups: MenuAction[][], clientPoint: Point) {
    point = clientPoint;
    menu.setAttribute("aria-label", t("画板右键菜单"));
    menu.innerHTML = groups.filter(group => group.length).map((group, index) =>
      `<div role="group"${index === 0 ? ' class="menu-quick"' : ""}>${group.map(item =>
        renderItem(item) + (item.children ? `<div class="menu-submenu" role="group" hidden>${item.children.map(renderItem).join("")}</div>` : ""),
      ).join("")}</div>`,
    ).join("");
    menu.hidden = false;
    position();
    menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }

  function toggleChildren(button: HTMLButtonElement, open: boolean) {
    const submenu = button.nextElementSibling as HTMLElement;
    button.setAttribute("aria-expanded", String(open));
    submenu.hidden = !open;
    position();
    if (open) submenu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    else button.focus();
  }

  menu.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-command]");
    if (!button) return;
    if (button.hasAttribute("aria-expanded")) toggleChildren(button, button.getAttribute("aria-expanded") !== "true");
    else {
      close(true);
      run(button.dataset.command!, point);
    }
  });
  menu.addEventListener("keydown", event => {
    const active = document.activeElement as HTMLButtonElement;
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "ArrowRight" && active.hasAttribute("aria-expanded")) {
      event.preventDefault();
      toggleChildren(active, true);
      return;
    }
    if (event.key === "ArrowLeft" && active.parentElement?.classList.contains("menu-submenu")) {
      event.preventDefault();
      toggleChildren(active.parentElement.previousElementSibling as HTMLButtonElement, false);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const commands = [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(button => !button.closest("[hidden]"));
    const index = commands.indexOf(active);
    const next = event.key === "Home" ? 0 : event.key === "End" ? commands.length - 1 :
      (index + (event.key === "ArrowDown" ? 1 : -1) + commands.length) % commands.length;
    commands[next]?.focus({ preventScroll: false });
  });
  menu.addEventListener("contextmenu", event => event.preventDefault());
  document.addEventListener("pointerdown", event => {
    if (!menu.contains(event.target as Node)) close();
  }, { capture: true });
  window.addEventListener("resize", () => close());
  anchor.addEventListener("scroll", () => close(), { passive: true });

  return { show, close };
}
