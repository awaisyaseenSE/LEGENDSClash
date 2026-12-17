// Fighter Selection screen (home). Pure DOM; consumes selection state and
// emits changes. Radio groups support arrow-key navigation (roving tabindex).
const $ = (id) => document.getElementById(id);

function radioGroup(container, items, { selected, render, onSelect, columns = 0 }) {
  container.innerHTML = '';
  const buttons = items.map((it, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.id = it.id;
    render(b, it, i);
    b.addEventListener('click', () => onSelect(it.id, true));
    container.appendChild(b);
    return b;
  });
  container.addEventListener('keydown', (e) => {
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + buttons.length) % buttons.length;
    else if (e.key === 'ArrowDown' && columns) n = Math.min(buttons.length - 1, i + columns);
    else if (e.key === 'ArrowUp' && columns) n = Math.max(0, i - columns);
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = buttons.length - 1;
    if (n >= 0) {
      e.preventDefault();
      buttons[n].focus();
      onSelect(buttons[n].dataset.id, true);
    }
  });
  const set = (id) => {
    for (const b of buttons) {
      const on = b.dataset.id === id;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    }
  };
  set(selected);
  return { set, buttons };
}

export function createSelectUI({ fighters, arenas, difficulties, selection, onChange, onFight, sound }) {
  const sel = { ...selection };
  const portraits = {};
  const arenaThumbs = {};

  const roster = radioGroup($('roster'), fighters, {
    selected: sel.fighter,
    columns: 10,
    render(b, f) {
      b.className = 'tile';
      b.setAttribute('aria-label', `${f.name}, ${f.style}`);
      b.innerHTML = `<img alt="" draggable="false" /><span class="badge badge--p1"><svg aria-hidden="true"><use href="#i-check"/></svg>YOU</span><span class="badge badge--cpu">CPU</span><span class="tile-name">${f.name}</span>`;
    },
    onSelect(id) {
      if (sel.fighter === id) return;
      sel.fighter = id;
      sound('select');
      refresh();
      onChange({ ...sel }, 'fighter');
    },
  });

  const arenaSeg = radioGroup($('arena-seg'), arenas, {
    selected: sel.arena,
    render(b, a) {
      b.setAttribute('aria-label', a.name);
      b.innerHTML = `<img alt="" draggable="false" /><span>${a.name}</span>`;
    },
    onSelect(id) {
      if (sel.arena === id) return;
      sel.arena = id;
      sound('ui');
      refresh();
      onChange({ ...sel }, 'arena');
    },
  });

  const diffSeg = radioGroup($('diff-seg'), difficulties, {
    selected: sel.difficulty,
    render(b, d) {
      b.textContent = d.name;
    },
    onSelect(id) {
      if (sel.difficulty === id) return;
      sel.difficulty = id;
      sound('ui');
      refresh();
      onChange({ ...sel }, 'difficulty');
    },
  });

  const cpuOptions = [...fighters.map((f) => f.id), 'random'];
  const stepCpu = (d) => {
    const i = cpuOptions.indexOf(sel.cpu);
    sel.cpu = cpuOptions[(i + d + cpuOptions.length) % cpuOptions.length];
    sound('ui');
    refresh();
    onChange({ ...sel }, 'cpu');
  };
  $('opp-prev').addEventListener('click', () => stepCpu(-1));
  $('opp-next').addEventListener('click', () => stepCpu(1));
  $('btn-fight').addEventListener('click', () => onFight({ ...sel }));

  function refresh() {
    const f = fighters.find((x) => x.id === sel.fighter);
    $('f-name').textContent = f.name;
    $('f-style').textContent = f.style;
    $('f-special').textContent = f.special.name;
    $('f-special-desc').textContent = f.special.desc;
    for (const k of ['power', 'speed', 'defense']) {
      document.querySelector(`[data-stat="${k}"]`).style.width = `${f.stats[k]}%`;
      document.querySelector(`[data-val="${k}"]`).textContent = f.stats[k];
    }
    roster.set(sel.fighter);
    arenaSeg.set(sel.arena);
    diffSeg.set(sel.difficulty);
    const card = document.querySelector('.opp-card');
    const isRandom = sel.cpu === 'random';
    card.classList.toggle('is-random', isRandom);
    const cpu = fighters.find((x) => x.id === sel.cpu);
    $('opp-name').textContent = isRandom ? 'RANDOM' : cpu.name;
    $('opp-style').textContent = isRandom ? 'Any of the 10 fighters' : cpu.style;
    if (!isRandom && portraits[cpu.id]) $('opp-portrait').src = portraits[cpu.id];
    for (const b of roster.buttons) b.classList.toggle('is-cpu', b.dataset.id === sel.cpu);
    $('btn-fight').setAttribute('aria-label', `Fight: ${f.name} versus ${isRandom ? 'a random opponent' : cpu.name}`);
  }

  refresh();

  return {
    get selection() {
      return { ...sel };
    },
    setPortrait(id, url) {
      portraits[id] = url;
      const b = roster.buttons.find((x) => x.dataset.id === id);
      if (b) b.querySelector('img').src = url;
      refresh();
    },
    setArenaThumb(id, url) {
      arenaThumbs[id] = url;
      const b = arenaSeg.buttons.find((x) => x.dataset.id === id);
      if (b) b.querySelector('img').src = url;
    },
    setRecord(r, persistent) {
      const el = $('record');
      el.innerHTML = `<span>W <b>${r.wins}</b></span><span>L <b>${r.losses}</b></span><span>Streak <b>${r.streak}</b></span>${persistent ? '' : '<span title="Progress cannot be saved in this browser mode">· not saved</span>'}`;
    },
    focusFight() {
      $('btn-fight').focus({ preventScroll: true });
    },
  };
}
