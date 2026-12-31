// Development only: never bundled into a production build (see the import.meta.env.DEV guard in main.js).
// ?dev opens the panel, ?preview=cat (or "all") shows imported models on their own.
import * as THREE from 'three';
import { GIFT_IDS, GIFTS } from './config/gifts.js';
import { MODIFIERS } from './config/modifiers.js';
import { UPGRADES } from './config/upgrades.js';
import { modelIds } from './view/assets.js';
import { makeModel } from './view/giftview.js';
import { next } from './guide.js';
import { fixtures } from './sim/physics.js';
import * as Save from './core/save.js';

export function install(game) {
  const q = new URLSearchParams(location.search);
  const api = window.__WH = {
    game, get shift() { return game.shift; },
    night(n, up) { game.save ??= Save.fresh(); game.save.night = n; game.save.tutorial = true; if (up) game.save.up = up; game.play(); game.begin(); return true; },
    spawn(id, mods = []) { const s = game.shift, g = s.spawn(id, mods); return g.uid; },
    clearBelt() { const s = game.shift; s.spawnT = 1e9; s.eventCd = 1e9; s.intro = []; s.gifts = []; s.stations.forEach((st, i) => Object.assign(st, s.freshStation(i))); s.tape.holder = null; },
    coins(n = 500) { game.save.coins += n; Save.persist(game.save); }, all() { return Object.fromEntries(UPGRADES.map((u) => [u.id, u.max])); },
    /** Advances the game without drawing (transforms are still refreshed, as a frame would), for slow software-rendered test machines. */
    run(sec) { api.lazy(); for (let t = 0; t < sec - 1e-6; t += 1 / 30) { api.time += Math.min(1 / 30, sec - t); game.step(Math.min(1 / 30, sec - t)); } game.stage.scene.updateMatrixWorld(); }, time: 0,
    /** Stops drawing (and real-time stepping); draw() renders one frame on demand. */
    lazy() { if (api.real) return; game.stage.lazy = game.stage.open = true; api.real = game.stage.render.bind(game.stage); game.stage.render = () => {}; game.loop = () => {}; game.input.clock = () => api.time * 1000; }, draw() { api.lazy(); game.step(0.001); api.real(); },
    screen(o) { return game.floor.screen(o); }, guide() { return next(game.shift, game.floor); }, colliders(on = !api.boxes) { on ? showColliders() : (api.boxes?.removeFromParent(), api.boxes = null); }, event(id) { game.shift.startEvent(id); }, models: modelIds,
  };
  /** Everything solid on the bench: machines orange, presents green, held ones blue. Redrawn every frame. */
  const showColliders = () => {
    const g = api.boxes = new THREE.Group(); game.stage.scene.add(g); const mat = (c) => new THREE.LineBasicMaterial({ color: c, depthTest: false }), M = [mat('#ff8a3a'), mat('#6dff8a'), mat('#6ab8ff')], tick = () => {
      if (api.boxes !== g) return; g.clear(); const s = game.shift || game.demoShift, add = (geo, m, x, y, z, rot = 0) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo), M[m]); l.position.set(x, y, z); l.rotation.y = rot; l.renderOrder = 9; g.add(l); };
      for (const f of s.table.fixed) f.r ? add(new THREE.CylinderGeometry(f.r, f.r, f.top, 16), 0, f.x, f.top / 2, f.z) : add(new THREE.BoxGeometry(f.hx * 2, f.top, f.hz * 2), 0, f.x, f.top / 2, f.z, -(f.rot || 0));
      for (const b of s.gifts) add(new THREE.CylinderGeometry(b.r, b.r, 0.5, 16), b.state === 'HELD' ? 2 : 1, b.x, b.y + 0.25, b.z); requestAnimationFrame(tick);
    }; tick();
  };
  if (q.has('preview')) {
    const wait = setInterval(() => { if (modelIds().length < 1) return; clearInterval(wait); setTimeout(() => { const ids = q.get('preview') === 'all' ? GIFT_IDS : [q.get('preview')]; game.ui.show('preview', Object.assign(document.createElement('div'), { className: 'veil', innerHTML: `<div class="ledger" style="grid-template-rows:auto 1fr"><h2>${modelIds().join(', ')}</h2><div class="grid" style="grid-template-columns:repeat(5,1fr)">${ids.map((id) => `<figure><img src="${game.giftIcon(id)}" style="width:100%;height:auto"><figcaption>${id} ${makeModel(GIFTS[id]).size.toArray().map((n) => n.toFixed(2)).join(' x ')}</figcaption></figure>`).join('')}</div></div>` })); }, 800); }, 100);
  }
  if (!q.has('dev')) return;
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;right:0;bottom:0;z-index:99;background:#111c;color:#fff;padding:8px;font:12px monospace;display:flex;flex-wrap:wrap;gap:4px;max-width:340px';
  const btn = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'background:#444;padding:2px 6px'; b.onclick = f; p.append(b); }, sel = document.createElement('select'); sel.innerHTML = '<option value="">no modifier</option>' + Object.keys(MODIFIERS).map((m) => `<option>${m}</option>`).join(''); p.append(sel);
  GIFT_IDS.forEach((id) => btn(id, () => api.spawn(id, sel.value ? [sel.value] : []))); [1, 2, 3, 4, 5].forEach((n) => btn(`night ${n}`, () => api.night(n))); btn('+500', () => api.coins()); btn('colliders', () => api.colliders()); btn('all upgrades', () => { game.save.up = api.all(); api.night(game.save.night); }); document.body.append(p);
  api.THREE = THREE;
}
