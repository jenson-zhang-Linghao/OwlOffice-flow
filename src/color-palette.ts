import { bindTranslations } from "./i18n";
import { icon } from "./icons";

export type ColorField = "textColor" | "fill" | "stroke";

interface ColorSelection {
  label: string;
  current: string | null;
  recent: string;
  contrastAgainst: string;
  minContrast: number;
  clearLabel?: string;
}

const theme = ["#ffffff", "#000000", "#e7e6e6", "#0e263b", "#155c78", "#e97132", "#196b24", "#0f9ed5", "#a02b93", "#4ea72e"];
const standard = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];
const direction: Record<string, number | undefined> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 };
const channels = (color: string) => [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));

function mix(color: string, target: number, weight: number) {
  return "#" + channels(color).map(channel => Math.round(channel + (target - channel) * weight).toString(16).padStart(2, "0")).join("");
}

const shades = [
  ["#f2f2f2", "#d9d9d9", "#bfbfbf", "#a6a6a6", "#808080"],
  ["#808080", "#595959", "#404040", "#262626", "#0d0d0d"],
  ["#cecece", "#adadad", "#8b8b8b", "#747474", "#454545"],
  ...theme.slice(3).map(color => [mix(color, 255, .8), mix(color, 255, .6), mix(color, 255, .4), mix(color, 0, .25), mix(color, 0, .5)]),
];

function luminance(color: string) {
  const [r, g, b] = channels(color).map(value => {
    const s = value / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

function swatches(colors: string[]) {
  return colors.map(color => `<button type="button" class="palette-color" data-palette-color="${color}"
    style="--swatch:${color}" title="${color.toUpperCase()}" aria-label="${color.toUpperCase()}" aria-pressed="false"></button>`).join("");
}

export function createColorPalette(apply: (field: ColorField, color: string | null) => void) {
  const panel = document.createElement("div");
  panel.id = "ribbon-color-palette";
  panel.className = "color-palette";
  panel.setAttribute("role", "dialog");
  panel.hidden = true;
  panel.innerHTML = `
    <label class="palette-contrast"><input type="checkbox">仅限高对比度</label>
    <button type="button" class="palette-clear" aria-pressed="false"></button>
    <section><h3>主题颜色</h3>
      <div class="palette-grid">${swatches(theme)}</div>
      <div class="palette-grid palette-shades">${swatches(shades[0].flatMap((_, row) => shades.map(column => column[row])))}</div>
    </section>
    <section><h3>标准色</h3><div class="palette-grid">${swatches(standard)}</div></section>
    <div class="palette-more">
      <button type="button" class="palette-more-button">${icon("palette", 17)}更多颜色…</button>
      <input type="color" class="palette-native" aria-label="自定义颜色" tabindex="-1">
    </div>`;
  document.body.append(panel);
  const localize = bindTranslations(panel);
  localize();
  const contrast = panel.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const clear = panel.querySelector<HTMLButtonElement>(".palette-clear")!;
  const more = panel.querySelector<HTMLButtonElement>(".palette-more-button")!;
  const native = panel.querySelector<HTMLInputElement>('input[type="color"]')!;
  const buttons = [...panel.querySelectorAll<HTMLButtonElement>("[data-palette-color]")];
  let active: { trigger: HTMLButtonElement; field: ColorField; options: ColorSelection } | undefined;

  function position() {
    const bounds = active!.trigger.getBoundingClientRect();
    const edge = 8;
    const left = Math.max(edge, Math.min(bounds.left, window.innerWidth - panel.offsetWidth - edge));
    const top = Math.max(edge, Math.min(bounds.bottom + 5, window.innerHeight - panel.offsetHeight - edge));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  function updateSwatches() {
    if (!active) return;
    const surface = luminance(active.options.contrastAgainst);
    for (const button of buttons) {
      const color = button.dataset.paletteColor!;
      const light = luminance(color);
      const ratio = (Math.max(light, surface) + .05) / (Math.min(light, surface) + .05);
      button.disabled = contrast.checked && ratio < active.options.minContrast;
      button.setAttribute("aria-pressed", String(color === active.options.current));
    }
  }

  function close(restoreFocus = false) {
    if (!active) return;
    const { trigger } = active;
    active = undefined;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus && !trigger.disabled) trigger.focus({ preventScroll: true });
  }

  function toggle(trigger: HTMLButtonElement, field: ColorField, options: ColorSelection) {
    if (active?.trigger === trigger) {
      close(true);
      return;
    }
    close();
    active = { trigger, field, options };
    panel.setAttribute("aria-label", options.label);
    clear.hidden = !options.clearLabel;
    clear.textContent = options.clearLabel ?? "";
    clear.setAttribute("aria-pressed", String(options.current === null));
    native.value = options.recent;
    trigger.setAttribute("aria-expanded", "true");
    panel.hidden = false;
    updateSwatches();
    position();
    const selected = options.current === null && options.clearLabel ? clear :
      buttons.find(button => !button.disabled && button.dataset.paletteColor === options.current);
    (selected || contrast).focus({ preventScroll: true });
  }

  function choose(color: string | null) {
    if (!active) return;
    const { field } = active;
    close(true);
    apply(field, color);
  }

  contrast.addEventListener("change", updateSwatches);
  clear.addEventListener("click", () => choose(null));
  more.addEventListener("click", () => {
    if (typeof native.showPicker === "function") native.showPicker();
    else native.click();
  });
  native.addEventListener("change", () => choose(native.value));
  panel.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-palette-color]");
    if (button && !button.disabled) choose(button.dataset.paletteColor!);
  });
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
    const action = direction[event.key];
    const current = (event.target as Element).closest<HTMLButtonElement>("[data-palette-color]");
    if (!action || !current) return;
    event.preventDefault();
    const start = buttons.indexOf(current);
    for (let index = start + action; index >= 0 && index < buttons.length; index += action) {
      if (!buttons[index].disabled) {
        buttons[index].focus();
        break;
      }
    }
  });
  document.addEventListener("pointerdown", event => {
    const target = event.target as Node;
    if (active && !panel.contains(target) && !active.trigger.contains(target)) close();
  }, { capture: true });
  panel.addEventListener("focusout", event => {
    const next = event.relatedTarget as Node | null;
    if (next && !panel.contains(next) && !active?.trigger.contains(next)) close();
  });
  window.addEventListener("resize", () => close());
  return { toggle, close, localize };
}
