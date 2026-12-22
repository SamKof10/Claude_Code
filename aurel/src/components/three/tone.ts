/** Flips a pinned scene between ink-on-light and paper-on-dark. */
export function setTone(el: HTMLElement, dark: boolean) {
  const tone = dark ? "dark" : "light";
  if (el.dataset.tone === tone) return;
  el.dataset.tone = tone;
  if (dark) el.dataset.navTheme = "dark";
  else delete el.dataset.navTheme;
  window.dispatchEvent(new Event("tonechange"));
}
