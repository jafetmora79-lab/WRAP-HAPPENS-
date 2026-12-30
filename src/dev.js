// Development only: never bundled into a production build (see the import.meta.env.DEV guard in main.js).
// ?dev opens the panel, ?preview=cat (or "all") shows imported models on their own.
import * as THREE from 'three';
import { GIFT_IDS, GIFTS } from './config/gifts.js';
import { MODIFIERS } from './config/modifiers.js';
import { UPGRADES } from './config/upgrades.js';
import { modelIds } from './view/assets.js';
import { makeModel } from './view/giftview.js';
import * as Save from './core/save.js';

export function install(game) {
  const q = new URLSearchParams(location.search);
  const api = window.__WH = {
    game, get shift() { return game.shift; },
    night(n, up) { game.save ??= Save.fresh(); game.save.night = n; game.save.tutorial = true; if (up) game.save.up = up; game.play(); game.begin(); return true; },
    spawn(id, mods = []) { const s = game.shift, g = s.spawn(id, mods); return g.uid; },
    clearBelt() { const s = game.shift; s.spawnT = 1e9; s.eventCd = 1e9; s.intro = []; s.gifts = []; s.stations.forEach((st, i) => Object.assign(st, s.freshStation(i))); s.tape.holder = null; },
    coins(n = 500) { game.save.coins += n; Save.persist(game.save); }, all() { return Object.fromEntries(UPGRADES.map((u) => [u.id, u.max])); },
    /** Advances the game without drawing, for slow software-rendered test machines. */
    run(sec) { api.lazy(); for (let t = 0; t < sec; t += 1 / 30) game.step(1 / 30); },
    /** Stops drawing (and real-time stepping); draw() renders one frame on demand. */
    lazy() { if (api.real) return; api.real = game.stage.render.bind(game.stage); game.stage.render = () => {}; game.loop = () => {}; }, draw() { api.lazy(); game.step(0.001); api.real(); },
    screen(o) { return game.floor.screen(o); }, event(id) { game.shift.startEvent(id); }, models: modelIds,
  };
  if (q.has('preview')) {
    const wait = setInterval(() => { if (modelIds().length < 1) return; clearInterval(wait); setTimeout(() => { const ids = q.get('preview') === 'all' ? GIFT_IDS : [q.get('preview')]; game.ui.show('preview', Object.assign(document.createElement('div'), { className: 'veil', innerHTML: `<div class="ledger" style="grid-template-rows:auto 1fr"><h2>${modelIds().join(', ')}</h2><div class="grid" style="grid-template-columns:repeat(5,1fr)">${ids.map((id) => `<figure><img src="${game.giftIcon(id)}" style="width:100%;height:auto"><figcaption>${id} ${makeModel(GIFTS[id]).size.toArray().map((n) => n.toFixed(2)).join(' x ')}</figcaption></figure>`).join('')}</div></div>` })); }, 800); }, 100);
  }
  if (!q.has('dev')) return;
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;right:0;bottom:0;z-index:99;background:#111c;color:#fff;padding:8px;font:12px monospace;display:flex;flex-wrap:wrap;gap:4px;max-width:340px';
  const btn = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'background:#444;padding:2px 6px'; b.onclick = f; p.append(b); }, sel = document.createElement('select'); sel.innerHTML = '<option value="">no modifier</option>' + Object.keys(MODIFIERS).map((m) => `<option>${m}</option>`).join(''); p.append(sel);
  GIFT_IDS.forEach((id) => btn(id, () => api.spawn(id, sel.value ? [sel.value] : []))); [1, 2, 3, 4, 5].forEach((n) => btn(`night ${n}`, () => api.night(n))); btn('+500', () => api.coins()); btn('all upgrades', () => { game.save.up = api.all(); api.night(game.save.night); }); document.body.append(p);
  api.THREE = THREE;
}
