// Battle HUD: health, timer, round pips, special meters, announcer.
// DOM writes happen only when a displayed value changes.
import { WINS_NEEDED } from '../game/rounds.js';

const $ = (id) => document.getElementById(id);

export function createHUD() {
  const el = {
    hp: [$('hud-p1-hp'), $('hud-p2-hp')],
    meter: [$('hud-p1-meter'), $('hud-p2-meter')],
    pips: [$('hud-p1-pips'), $('hud-p2-pips')],
    name: [$('hud-p1-name'), $('hud-p2-name')],
    img: [$('hud-p1-img'), $('hud-p2-img')],
    timer: $('hud-timer'),
    round: $('hud-round'),
    ann: $('announcer'),
    special: $('btn-special'),
  };
  const fill = el.hp.map((h) => h.querySelector('.hp-fill'));
  const trail = el.hp.map((h) => h.querySelector('.hp-trail'));
  const num = el.hp.map((h) => h.querySelector('.hp-num'));
  const meterFill = el.meter.map((m) => m.querySelector('i'));
  let last = {};
  let annTimer = 0;

  function setup(defs, portraits) {
    last = {};
    for (let i = 0; i < 2; i++) {
      el.name[i].textContent = defs[i].name;
      el.img[i].src = portraits[defs[i].id] || '';
      el.img[i].alt = defs[i].name;
      el.pips[i].innerHTML = Array.from({ length: WINS_NEEDED }, () => '<span class="pip"></span>').join('');
    }
    clearAnnounce();
  }

  function update(m) {
    for (let i = 0; i < 2; i++) {
      const f = m.fighters[i];
      const hpPct = Math.max(0, f.hp / f.maxHp);
      const key = `hp${i}`;
      if (last[key] !== f.hp || last[`max${i}`] !== f.maxHp) {
        last[key] = f.hp;
        last[`max${i}`] = f.maxHp;
        fill[i].style.transform = `scaleX(${hpPct})`;
        trail[i].style.transform = `scaleX(${hpPct})`;
        num[i].textContent = Math.ceil(f.hp);
        el.hp[i].classList.toggle('is-low', hpPct <= 0.25);
        el.hp[i].setAttribute('aria-valuenow', String(Math.ceil(f.hp)));
        el.hp[i].setAttribute('aria-valuemax', String(f.maxHp));
      }
      const mt = Math.floor(f.meter);
      if (last[`m${i}`] !== mt) {
        last[`m${i}`] = mt;
        meterFill[i].style.transform = `scaleX(${mt / 100})`;
        const ready = mt >= 100;
        el.meter[i].classList.toggle('is-ready', ready);
        el.meter[i].setAttribute('aria-label', `${i === 0 ? 'Your' : 'CPU'} special meter ${ready ? 'ready' : `${mt} percent`}`);
        if (i === 0) {
          el.special.style.setProperty('--m', mt);
          el.special.classList.toggle('is-ready', ready);
          el.special.setAttribute('aria-label', ready ? 'Special ready' : `Special (meter ${mt}%)`);
        }
      }
      if (last[`w${i}`] !== m.wins[i]) {
        last[`w${i}`] = m.wins[i];
        [...el.pips[i].children].forEach((p, k) => p.classList.toggle('on', k < m.wins[i]));
        el.pips[i].setAttribute('aria-label', `${m.wins[i]} rounds won`);
      }
    }
    const secs = Math.ceil(m.clock);
    if (last.t !== secs) {
      last.t = secs;
      el.timer.textContent = String(secs);
      el.timer.classList.toggle('is-low', secs <= 10 && m.phase === 'active');
    }
    const rl = m.suddenDeath ? 'SUDDEN DEATH' : m.wins[0] === 1 && m.wins[1] === 1 ? 'FINAL ROUND' : `ROUND ${m.round}`;
    if (last.r !== rl) {
      last.r = rl;
      el.round.textContent = rl;
    }
  }

  function announce(text, sub = '', { hold = false, ms = 1000 } = {}) {
    clearTimeout(annTimer);
    el.ann.className = 'announcer';
    el.ann.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    void el.ann.offsetWidth; // restart animation
    el.ann.classList.add(hold ? 'hold' : 'show');
    if (!hold) annTimer = setTimeout(() => (el.ann.className = 'announcer'), ms + 50);
  }

  const comboEl = [$('combo-p1'), $('combo-p2')];
  const comboTimer = [0, 0];
  function showCombo(side, n, finisher) {
    const el = comboEl[side];
    clearTimeout(comboTimer[side]);
    el.className = `combo combo--p${side + 1}`;
    el.innerHTML = `<b>${n} HITS</b><span>${finisher ? 'KNOCKDOWN!' : 'COMBO'}</span>`;
    void el.offsetWidth;
    el.classList.add('show');
    comboTimer[side] = setTimeout(() => (el.className = `combo combo--p${side + 1}`), 1150);
  }

  function clearAnnounce() {
    clearTimeout(annTimer);
    el.ann.className = 'announcer';
    el.ann.textContent = '';
  }

  return { setup, update, announce, clearAnnounce, showCombo };
}
