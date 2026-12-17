// Modal helpers: show/hide with focus save/restore and a simple focus trap.
const stack = [];

function focusables(root) {
  return [...root.querySelectorAll('button, [href], summary, [tabindex]:not([tabindex="-1"])')].filter((e) => !e.disabled && e.offsetParent !== null);
}

export function openModal(el, { focus } = {}) {
  if (!el.hidden) return;
  stack.push({ el, prev: document.activeElement });
  el.hidden = false;
  const target = focus || focusables(el)[0];
  if (target) requestAnimationFrame(() => target.focus({ preventScroll: true }));
}

export function closeModal(el) {
  if (el.hidden) return;
  el.hidden = true;
  const i = stack.findIndex((s) => s.el === el);
  if (i >= 0) {
    const [{ prev }] = stack.splice(i, 1);
    if (prev && prev.focus && document.contains(prev) && prev.offsetParent !== null) prev.focus({ preventScroll: true });
  }
}

export function topModal() {
  return stack.length ? stack[stack.length - 1].el : null;
}

export function anyModalOpen() {
  return stack.length > 0;
}

/** Keep Tab focus inside the top modal. */
export function installFocusTrap() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const m = topModal();
    if (!m) return;
    const f = focusables(m);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!m.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  });
}

export function setToggle(btn, on) {
  btn.setAttribute('aria-checked', on ? 'true' : 'false');
}

export function segmented(container, items, selected, onSelect) {
  container.innerHTML = '';
  const btns = items.map((it) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.textContent = it.name;
    b.dataset.id = it.id;
    b.addEventListener('click', () => {
      set(it.id);
      onSelect(it.id);
    });
    container.appendChild(b);
    return b;
  });
  const set = (id) => btns.forEach((b) => b.setAttribute('aria-checked', b.dataset.id === id ? 'true' : 'false'));
  set(selected);
  return { set };
}
