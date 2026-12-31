// All DOM. The game tells it what to show; it answers through the `on` callbacks.
import { GIFTS, GIFT_IDS, TOOLS } from '../config/gifts.js';
import { MODIFIERS } from '../config/modifiers.js';
import { UPGRADES, upgradeCost } from '../config/upgrades.js';
import { NIGHTS } from '../config/nights.js';
import { RANKS, giftRecord } from '../core/save.js';
import { comboMultiplier } from '../config/economy.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const time = (s) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
const num = (n) => Math.round(n).toLocaleString('en');
const coin = '<i class="coin" aria-hidden="true"></i>';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export class UI {
  constructor(root, on) {
    this.root = root; this.on = on; this.shown = null;
    this.hud = h(`<div class="hud" hidden>
      <div class="tag tag-l"><b class="night"></b><span class="date"></span><div class="quota"><div class="bar"><i></i></div><span class="count"></span></div></div>
      <div class="tag tag-c"><span class="clock" role="timer"></span></div>
      <div class="tag tag-r"><div class="money">${coin}<b></b></div><div class="combo"><b></b><span></span></div></div>
      <button class="finish btn red" hidden>Finish shift</button>
      <button class="pausebtn" aria-label="Pause"><i></i><i></i></button>
      <div class="banner" aria-live="polite"></div><div class="ticket" hidden></div><div class="hint"></div>
      <div class="coach" hidden><p></p><button class="link">Skip the lesson</button></div><svg class="demo" hidden><path/><circle class="to" r="26"/><circle class="tap" r="8"/><g class="hand"><path d="M-4 0c-3 0-5 2-5 5v17l-4-4c-3-3-7 0-5 4l8 15c2 4 5 6 10 6h5c7 0 11-5 11-11V17c0-5-7-5-7-1 0-5-7-5-7-1 0-5-6-5-6 0V5c0-3-2-5-5-5z"/></g></svg></div>`);
    this.floats = h('<div class="floats" aria-hidden="true"></div>'); this.layer = h('<div class="layer"></div>'); this.speech = h('<div class="speech" role="status" hidden><p></p></div>'); root.append(this.hud, this.floats, this.speech, this.layer);
    this.$ = (s) => this.hud.querySelector(s); this.$('.finish').onclick = () => on.finish(); this.$('.pausebtn').onclick = () => on.pause(); this.$('.coach .link').onclick = () => on.skip();
    root.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && b !== this.lastHover) on.sound('hover'); this.lastHover = b; }); root.addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('.buy')) on.sound('click'); });
    this.fly = 0;
  }
  float(p, text, cls = '') { if (!text) return; const e = h(`<span class="float ${cls}">${cls.startsWith('coin') ? coin : ''}${text}</span>`); if (cls === 'coin perfect') e.append(h('<em>Perfect!</em>')); e.style.left = `${Math.max(70, Math.min(innerWidth - 70, p.x))}px`; e.style.top = `${Math.max(90, p.y)}px`; this.floats.append(e); setTimeout(() => e.remove(), 1300); if (this.floats.children.length > 14) this.floats.firstChild.remove(); }

  /** A short remark in a bubble pinned to whoever says it. It never takes the pointer. */
  say(text, at, ms = 3200) { const s = this.speech; s.firstChild.textContent = text; s.hidden = false; this.speaker = at; this.follow(); s.firstChild.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.2,1.4,.4,1)' }); clearTimeout(this.sayEnd); this.sayEnd = setTimeout(() => this.hush(), ms); }
  hush() { this.speech.hidden = true; this.speaker = null; }
  follow() { if (!this.speaker) return; const p = this.speaker(), w = this.speech.firstChild.offsetWidth / 2 + 10; this.speech.style.transform = `translate(${Math.max(w, p.x).toFixed(1)}px, ${Math.max(150, p.y).toFixed(1)}px)`; }
  finale(skip) { const el = h('<div class="finale"><h2>Merry Christmas!</h2><button class="btn" data-focus>Skip</button></div>'); el.onclick = skip; this.show('finale', el); }

  // -------------------------------------------------------------- playing
  startHud(s) {
    this.hud.hidden = false; this.shown = null; this.coins = 0; this.cache = {}; this.$('.night').textContent = s.endless ? 'Overtime' : `Night ${s.night}`; this.$('.date').textContent = s.cfg.date; this.$('.ticket').hidden = true; this.$('.finish').hidden = !s.endless; this.$('.banner').innerHTML = ''; this.coach(null);
    this.hud.classList.toggle('endless', s.endless);
  }
  stopHud() { this.hud.hidden = true; }
  set(key, v, fn) { if (this.cache[key] !== v) { this.cache[key] = v; fn(v); } }
  tick(s, bank, hint) {
    this.set('clock', time(s.timeLeft), (v) => (this.$('.clock').textContent = v)); this.set('late', s.timeLeft < 30, (v) => this.$('.tag-c').classList.toggle('late', v)); this.set('held', s.tutorial, (v) => this.$('.tag-c').classList.toggle('held', v));
    this.set('count', s.endless ? `${s.stats.delivered} sent` : `${s.stats.delivered} / ${s.quota}`, (v) => { this.$('.count').textContent = v; this.$('.bar i').style.width = `${s.endless ? 100 : Math.min(100, (s.stats.delivered / s.quota) * 100)}%`; bump(this.$('.quota')); }); this.set('met', s.quotaMet, (v) => { this.$('.tag-l').classList.toggle('met', v); if (v) this.$('.finish').hidden = false; });
    this.coins += (s.stats.coins - this.coins) * 0.18; if (s.stats.coins - this.coins < 0.6) this.coins = s.stats.coins; this.set('coins', num(bank + this.coins), (v) => (this.$('.money b').textContent = v));
    this.set('combo', s.combo, (v) => { const m = comboMultiplier(v), el = this.$('.combo'); el.classList.toggle('on', v > 0); el.dataset.tier = m; el.querySelector('b').textContent = `x${m}`; el.querySelector('span').textContent = `${v} in a row`; bump(el); });
    this.set('hint', s.tutorial ? '' : hint, (v) => { const e = this.$('.hint'); e.textContent = v; e.classList.toggle('on', !!v); });
  }
  ticket(g) {
    if (this.shown) return; const t = this.$('.ticket'), o = g.order; t.hidden = false; t.innerHTML = `<div class="paper"><small>Order for</small><b>${o.to}</b><small>One gift</small><b>${o.item}</b><small>Special instructions</small><i>${o.note}</i>${g.mods.length ? `<div class="mods">${g.mods.map((m) => `<span style="--c:${MODIFIERS[m].color}">${MODIFIERS[m].name}</span>`).join('')}</div>` : ''}</div>`; t.firstChild.animate([{ transform: 'translateY(110%) rotate(5deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.3,.4,1)' });
  }
  banner(title, sub = '', ms = 2600) { const b = h(`<div class="note"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>`); this.$('.banner').replaceChildren(b); setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 350); }, ms); }
  coach(step, at) {
    const c = this.$('.coach'), d = this.$('.demo'); c.hidden = !step?.text; d.toggleAttribute('hidden', !at?.length); if (!step) { this.coachText = null; return; }
    if (step.text && this.coachText !== step.text) { this.coachText = step.text; c.querySelector('p').innerHTML = step.text; c.animate([{ transform: 'translateX(-50%) scale(.94)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 220, easing: 'ease-out' }); }
    if (!at?.length) { this.demoStep = null; return; }
    // the ghost hand: reach, press, pull along the path, let go, again
    if (this.demoStep !== step.step) { this.demoStep = step.step; this.demoT = 0; } this.demoT += step.dt; const L = 2.1, t = this.demoT % L, k = step.tap ? 0 : Math.min(1, Math.max(0, (t - 0.45) / 1.05)), e = k * k * (3 - 2 * k), q = e * (at.length - 1), a = at[Math.floor(q)], b = at[Math.min(at.length - 1, Math.floor(q) + 1)], f = q % 1, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, down = t > 0.3 && t < 1.65, end = at[at.length - 1], [line, to, ring, hand] = d.children;
    line.setAttribute('d', step.tap ? '' : 'M' + at.map((v) => `${v.x.toFixed(1)} ${v.y.toFixed(1)}`).join('L')); to.setAttribute('cx', end.x); to.setAttribute('cy', end.y); to.style.display = step.tap ? 'none' : ''; ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.setAttribute('r', down ? 15 : 7); hand.setAttribute('transform', `translate(${x} ${y}) scale(${down ? 0.92 : 1.08})`); hand.style.opacity = t < 0.2 ? t * 5 : t > 1.85 ? (L - t) * 4 : 1;
  }

  // -------------------------------------------------------------- screens
  show(name, el) { this.layer.replaceChildren(...(el ? [el] : [])); this.shown = name; if (el) { el.classList.add('screen'); el.querySelector('[data-focus]')?.focus({ preventScroll: true }); } return el; }
  clear() { this.show(null); }
  bind(el, map) { for (const [k, fn] of Object.entries(map)) el.querySelectorAll(`[data-a="${k}"]`).forEach((b) => (b.onclick = () => fn(b))); return el; }

  menu(save) {
    const go = save && (save.night > 1 || save.stats.shifts > 0 || save.tutorial || save.completed), el = h(`<div class="menu"><h1><span>Wrap</span><span>Happens!</span></h1><p>Five nights until Christmas.</p><nav>
      ${go ? `<button class="btn red" data-a="cont" data-focus>Continue <small>${save.completed ? 'Christmas is saved' : `Night ${save.night}, ${NIGHTS[save.night - 1].date}`}</small></button>` : ''}
      <button class="btn ${go ? '' : 'red'}" data-a="new" ${go ? '' : 'data-focus'}>New game</button>${save?.completed ? `<button class="btn green" data-a="endless">Endless shift <small>${save.endlessBest ? `Best: ${save.endlessBest}` : 'Christmas never ends'}</small></button>` : ''}
      <button class="btn" data-a="list">Naughty List</button><button class="btn" data-a="settings">Settings</button></nav></div>`);
    return this.bind(this.show('menu', el), { cont: this.on.cont, new: () => (go ? this.confirm('Start over?', 'Your coins, machines and Naughty List notes will be thrown in the stove.', 'Start over', this.on.newGame) : this.on.newGame()), endless: this.on.endless, list: () => this.on.list('menu'), settings: () => this.settings(() => this.on.menu()) });
  }
  confirm(title, text, yes, fn) { const d = h(`<dialog class="card"><h2>${title}</h2><p>${text}</p><div class="row"><button class="btn" data-a="no">Keep my save</button><button class="btn red" data-a="yes">${yes}</button></div></dialog>`); this.root.append(d); d.showModal(); const end = () => { d.close(); d.remove(); }; d.oncancel = () => setTimeout(() => d.remove()); this.bind(d, { no: end, yes: () => { end(); fn(); } }); }
  intro(night, cfg, fresh, icon, quota, go) {
    const el = h(`<div class="intro"><div class="sheet"><small>${cfg.date}</small><h2>${cfg.title}</h2><p class="goal">${cfg.endless ? 'Every delivery buys a little more time.' : `Wrap <b>${quota}</b> presents before the bell.`}</p>${fresh.length ? `<div class="arrivals"><small>New on the belt</small><ul>${fresh.map((id) => `<li><img src="${icon(id)}" alt=""><b>${GIFTS[id].name}</b></li>`).join('')}</ul></div>` : ''}<button class="btn red big" data-a="go" data-focus>${cfg.endless ? 'Clock in' : `Start night ${night}`}</button></div></div>`);
    this.bind(this.show('intro', el), { go });
  }
  pause() { const el = h(`<div class="veil"><div class="sheet narrow"><h2>On a cocoa break</h2><p>The belt has stopped. The cat has not.</p><div class="stack"><button class="btn red" data-a="resume" data-focus>Back to work</button><button class="btn" data-a="settings">Settings</button><button class="btn" data-a="quit">Leave the shift</button></div><small>Leaving now loses this shift's coins.</small></div></div>`); this.bind(this.show('pause', el), { resume: this.on.resume, settings: () => this.settings(() => this.pause()), quit: this.on.menu }); }
  settings(back) {
    const s = this.on.settings, slider = (k, name) => `<label><span>${name}</span><input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-k="${k}"></label>`;
    const el = h(`<div class="veil"><div class="sheet narrow"><h2>Settings</h2><div class="opts">${slider('master', 'Volume')}${slider('sfx', 'Effects')}${slider('music', 'Music')}<label><span>Mute everything</span><input type="checkbox" data-k="mute" ${s.mute ? 'checked' : ''}></label><label><span>Camera movement</span><input type="checkbox" data-k="motion" ${s.motion ? 'checked' : ''}></label><label><span>Graphics</span><select data-k="quality">${['low', 'medium', 'high'].map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label></div><button class="btn red" data-a="back" data-focus>Done</button></div></div>`);
    el.querySelectorAll('[data-k]').forEach((i) => (i.oninput = () => { s[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.type === 'range' ? Number(i.value) : i.value; this.on.setting(); })); this.bind(this.show('settings', el), { back });
  }
  summary(r, fresh, icon, save, next) {
    const ok = r.success, line = r.endless ? 'The bell always wins in the end.' : ok ? ['The cat has requested a transfer.', 'Santa nodded. Once.', 'Nobody lost a finger you can prove.', 'The incident board has been wiped.', 'Christmas is technically on schedule.'][r.night - 1] : 'You keep the coins and the machines. Santa quietly trims the quota.';
    const el = h(`<div class="veil side"><div class="sheet report"><small>Shift report${r.endless ? '' : `, ${NIGHTS[r.night - 1].date}`}</small><h2>${r.endless ? `${r.delivered} presents` : ok ? 'Quota met' : 'Quota missed'}</h2><div class="stamp ${ok ? 'ok' : 'no'}">${r.endless ? 'Overtime' : ok ? 'Approved' : 'Try again'}</div><p>${line}</p>
      <dl><div><dt>Delivered</dt><dd>${r.delivered}${r.endless ? '' : ` of ${r.quota}`}</dd></div><div><dt>Perfect wraps</dt><dd>${r.perfect}</dd></div><div><dt>Best combo</dt><dd>${r.maxCombo}</dd></div><div><dt>Escapes</dt><dd>${r.escapes}</dd></div><div class="sum"><dt>Coins earned</dt><dd>${coin}${num(r.coins)}</dd></div></dl>
      ${fresh.length ? `<div class="arrivals"><small>Added to the Naughty List</small><ul>${fresh.map((id) => `<li><img src="${icon(id)}" alt=""><b>${GIFTS[id].name}</b></li>`).join('')}</ul></div>` : ''}<div class="row"><button class="btn red big" data-a="next" data-focus>${next}</button></div></div></div>`);
    this.bind(this.show('summary', el), { next: this.on.afterSummary });
  }
  shop(save, icon, nextLabel) {
    const groups = ['Wrapping', 'Workstation', 'Economy']; this.tab ??= 'Wrapping';
    const night = save.completed ? 5 : save.night, state = (u) => { const l = save.up[u.id] || 0; return { l, max: l >= u.max, lock: (u.night || 1) > night, cost: upgradeCost(u.id, l) }; };
    const el = h(`<div class="veil shopveil"><div class="catalogue"><header><div><small>Elf Supply Co.</small><h2>Workshop Catalogue</h2></div><div class="purse">${coin}<b>${num(save.coins)}</b></div></header>
      <div class="tabs" role="tablist">${groups.map((g) => { const n = UPGRADES.filter((u) => u.group === g).filter((u) => { const s = state(u); return !s.max && !s.lock && s.cost <= save.coins; }).length; return `<button role="tab" aria-selected="${g === this.tab}" data-a="tab" data-g="${g}">${g === 'Economy' ? 'Paperwork' : g}${n ? `<em>${n}</em>` : ''}</button>`; }).join('')}</div>
      <div class="goods">${UPGRADES.filter((u) => u.group === this.tab).map((u) => { const s = state(u), ok = !s.max && !s.lock && s.cost <= save.coins; return `<article class="${s.max ? 'owned' : s.lock ? 'locked' : ''}" data-id="${u.id}"><img src="${icon(u.id)}" alt=""><div class="info"><h3>${u.name}</h3><div class="pips" aria-label="Level ${s.l} of ${u.max}">${Array.from({ length: u.max }, (_, i) => `<i class="${i < s.l ? 'on' : ''}"></i>`).join('')}</div><p class="now">${s.l || s.max ? u.effect(s.l) : `Now: ${u.effect(0)}`}</p>${s.max ? '' : `<p class="next">${u.effect(s.l + 1)}</p>`}</div>${s.max ? '<span class="sold">Installed</span>' : s.lock ? `<span class="sold">From night ${u.night}</span>` : `<button class="buy ${ok ? '' : 'poor'}" data-a="buy" data-id="${u.id}" aria-label="Buy ${u.name} for ${s.cost} coins">${coin}${num(s.cost)}</button>`}</article>`; }).join('')}</div>
      <footer><button class="btn" data-a="menu">Main menu</button><button class="btn" data-a="list">Naughty List</button><button class="btn red big" data-a="go">${nextLabel}</button></footer></div></div>`);
    this.bind(this.show('shop', el), { tab: (b) => { this.tab = b.dataset.g; this.shop(save, icon, nextLabel); }, buy: (b) => { const ok = this.on.buy(b.dataset.id); if (ok) { this.shop(save, icon, nextLabel); const c = this.layer.querySelector(`[data-id="${b.dataset.id}"]`); c?.animate([{ transform: 'scale(1.04) rotate(-.6deg)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); } else b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160 }); }, go: this.on.nextNight, list: () => this.on.list('shop'), menu: this.on.menu });
  }
  /** Santa's Naughty List. `preview(id, canvas)` keeps a turning model on the canvas. */
  list(save, icon, back) {
    const rec = (id) => save?.gifts[id] || giftRecord({ gifts: {} }, id), seen = GIFT_IDS.filter((id) => rec(id).seen); let cur = this.cur && rec(this.cur).seen ? this.cur : seen[0];
    const el = h(`<div class="veil"><div class="ledger"><header><h2>Santa's Naughty List</h2><small>${seen.length} of ${GIFT_IDS.length} identified</small></header><div class="cols"><div class="grid">${GIFT_IDS.map((id) => `<button data-a="pick" data-id="${id}" class="${rec(id).seen ? '' : 'unknown'}" ${rec(id).seen ? '' : 'disabled'} aria-label="${rec(id).seen ? GIFTS[id].name : 'Unknown present'}"><img src="${icon(id, !rec(id).seen)}" alt=""></button>`).join('')}</div><section class="entry"></section></div><footer><button class="btn red" data-a="back" data-focus>Close the book</button></footer></div></div>`);
    const paint = () => {
      const box = el.querySelector('.entry'); el.querySelectorAll('.grid button').forEach((b) => b.classList.toggle('on', b.dataset.id === cur));
      if (!cur) { box.innerHTML = '<p class="empty">Nobody here yet. Work a shift and the names will write themselves.</p>'; this.on.preview(null); return; }
      const g = GIFTS[cur], r = rec(cur); this.cur = cur;
      box.innerHTML = `<canvas width="440" height="440" title="Drag to turn"></canvas><div><h3>${g.name}</h3><p>${g.text}</p><dl><div><dt>Threat level</dt><dd>${g.threat}</dd></div><div><dt>Countermeasure</dt><dd>${g.counter}</dd></div><div><dt>Wrapped</dt><dd>${r.wrapped}</dd></div><div><dt>Escapes</dt><dd>${r.escapes}</dd></div></dl><div class="mods">${r.mods.map((m) => `<span style="--c:${MODIFIERS[m].color}">${MODIFIERS[m].name}</span>`).join('') || '<small>No unusual variants seen</small>'}</div></div>`; this.on.preview(cur, box.querySelector('canvas'));
    };
    this.bind(this.show('list', el), { pick: (b) => { cur = b.dataset.id; paint(); }, back: () => { this.on.preview(null); back(); } }); paint();
  }
  final(save) {
    const r = save.rank, s = save.stats, note = { S: 'He wants you to run the place. The goose objects.', A: 'You wrapped the unwrappable. Twice, in some cases.', B: 'Good hands, few scars, no lawsuits.', C: 'Thank you for your service. Please return the hat.', D: 'The reindeer are kind and rarely bite.', F: 'You are now entry sixteen.' }[r];
    const el = h(`<div class="veil"><div class="sheet final"><small>December 25, employee evaluation</small><h2>Christmas is saved</h2><div class="rank" data-r="${r}">${r}</div><h3>${RANKS[r]}</h3><p>${note}</p><dl><div><dt>Presents wrapped</dt><dd>${s.delivered}</dd></div><div><dt>Perfect wraps</dt><dd>${s.perfect}</dd></div><div><dt>Best combo</dt><dd>${s.maxCombo}</dd></div><div><dt>Escapes</dt><dd>${s.escapes}</dd></div><div class="sum"><dt>Coins earned</dt><dd>${coin}${num(s.coins)}</dd></div></dl><div class="row"><button class="btn" data-a="menu">Main menu</button><button class="btn red" data-a="endless" data-focus>Keep wrapping: endless shift</button></div></div></div>`);
    this.bind(this.show('final', el), { menu: this.on.menu, endless: this.on.shopEndless });
  }
}
function bump(e) { e.animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' }); }
export { TOOLS, plural };
