// One short message at a time, announced to screen readers.
const el = document.getElementById('toast');
let timer = 0;

export function toast(message, ms = 2800) {
  el.textContent = message;
  el.classList.remove('is-on');
  void el.offsetWidth;
  el.classList.add('is-on');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('is-on'), ms);
}
