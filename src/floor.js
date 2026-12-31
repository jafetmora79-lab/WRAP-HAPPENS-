// The shop floor: owns every view for the current Shift and turns simulation events into motion, sound and paper scraps.
import * as THREE from 'three';
import { GiftView, makeModel } from './view/giftview.js';
import { StationView, Flight } from './view/stationview.js';
import { TOOL_MODEL, toolBin, tapeRoll, tapeStand, bowModel, mat_, Machines, spool } from './view/props.js';
import { Scraps, Wreck, through, paperPieces, cardPieces, rehearse } from './view/damage.js';
import { cardMat } from './view/parcel.js';
import { Particles } from './view/fx.js';
import { group, shadows, geo, put, canvasTexture } from './view/kit.js';
import { onModel } from './view/assets.js';
import { GIFTS, TOOLS, BY_HAND } from './config/gifts.js';
import { PAPERS } from './config/palette.js';
import { isCard } from './config/handling.js';
import { STATIONS, TOOL_X, TOOL_Z, TAPE_HOME, BOW_HOME, RIBBON_HOME, BELT, CHUTE } from './config/layout.js';
import { damp, dist, clamp } from './core/util.js';
import { S } from './sim/gift.js';

const V = new THREE.Vector3(), CONFETTI = ['#c23a30', '#3f7a4c', '#f1e3c6', '#e0ac3e', '#4b79a8'];

export class Floor {
  constructor(stage, workshop, audio, snap) {
    Object.assign(this, { stage, workshop, audio, snap }); this.scene = stage.scene; this.views = new Map(); this.flights = []; this.days = 0; this.quiet = false; this.known = () => 9;
    const root = this.root = group(this.scene); this.mat0 = mat_(root, 0); this.machines = new Machines(root); this.fx = new Particles(root); this.scraps = new Scraps(root); this.wrecks = []; rehearse(root, cardMat());
    this.tools = {};
    for (const id of Object.keys(TOOLS)) { const bin = group(root, TOOL_X[id], 0.1, TOOL_Z - 0.14); const box = toolBin(); bin.add(box); const m = shadows(TOOL_MODEL[id]()); m.position.set(0, 0.06, 0); bin.add(m); this.tools[id] = { id, bin, model: m, lift: 0, pulse: 0 }; }
    const ts = tapeStand(); ts.position.set(TAPE_HOME.x, 0, TAPE_HOME.z); root.add(ts); this.roll = shadows(tapeRoll()); this.roll.position.set(TAPE_HOME.x, 0.04, TAPE_HOME.z); root.add(this.roll);
    const bh = group(root, BOW_HOME.x, 0, BOW_HOME.z); bh.add(toolBin()); this.bows = [0, 1, 3].map((p, i) => { const b = bowModel(p, 0.72); b.position.set((i - 1) * 0.15, 0.09 + (i === 1 ? 0.1 : 0), (i % 2) * 0.08); b.rotation.y = i; bh.add(b); return b; }); this.bowBin = bh;
    this.spool = group(root, RIBBON_HOME.x, 0, RIBBON_HOME.z); this.spool.add(shadows(spool(0, true)));
    this.stations = [0, 1].map((i) => new StationView(root, i)); for (const s of this.stations) s.cue = (k, o) => { this.sound(k === 'stamp' ? 'stamp' : 'punch'); if (k === 'stamp') this.stage.shake = Math.max(this.stage.shake, 0.14); else { o.getWorldPosition(V); this.fx.burst(V.x, V.y, V.z + 0.05, ['#efe3c8', PAPERS[s.pattern ?? 0].base], 4, { size: 0.035, up: 1, speed: 1 }); } };
    for (const s of this.stations) s.bite = (n) => this.bitten(s, n);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffdf94', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); this.ring.renderOrder = 2; root.add(this.ring);
    this.hand = group(root); this.hand.visible = false; this.ptr = new THREE.Vector3(0, 0.6, 1);
    this.bubbles = new Map();
    onModel((id) => { for (const v of this.views.values()) if (v.g.def.model === id) v.setModel(); });
  }
  /** Swaps in a new shift. `quiet` floors (menu, shop) make no sound. */
  start(shift, { quiet = false } = {}) {
    this.stop(); this.shift = shift; this.quiet = quiet; this.off = shift.on('*', (t, d) => this.event(t, d));
    this.workshop.crew.start(shift); this.machines.sync(shift.up); this.showTools(shift); for (const g of shift.gifts) this.add(g); this.setHand(null);
  }
  stop() { this.off?.(); for (const v of this.views.values()) v.dispose(); this.views.clear(); this.flights.forEach((f) => f.pkg.removeFromParent()); this.flights = []; this.wrecks.forEach((w) => w.end()); this.wrecks = []; for (const b of this.bubbles.values()) b.removeFromParent(); this.bubbles.clear(); for (const s of this.stations) { s.release()?.removeFromParent(); s.reset(); } this.tapeHead = null; }
  showTools(shift) { for (const [id, t] of Object.entries(this.tools)) t.bin.visible = TOOLS[id].night <= shift.night; }
  add(g) { const v = new GiftView(this.root, g); this.views.set(g.uid, v); v.onBite = (p, kind, n) => { this.sound(n ? 'munch' : 'thud', n); this.fx.burst(p.x, p.y + 0.14, p.z, { fish: ['#4f93ab', '#e58f72', '#f0e6d2'], bread: ['#d99a4e', '#f6e3bb', '#b9712f'], cookie: ['#dba864', '#4a2a1c', '#c98d4c'] }[kind], n ? 9 : 5, { size: 0.036, up: 2.1, speed: 1.3, spread: 0.12, life: 0.7 }); }; return v; }
  view(g) { return this.views.get(g.uid); }
  sound(n, a) { if (!this.quiet) this.audio.play(n, a); }
  float(pos, text, cls) { if (!this.quiet) this.ui?.float(this.screen(pos), text, cls); }
  screen(p) { V.set(p.x, p.y ?? 0, p.z).project(this.stage.camera); return { x: ((V.x + 1) / 2) * innerWidth, y: ((1 - V.y) / 2) * innerHeight }; }
  above(g) { return this.view(g)?.top(new THREE.Vector3()) ?? new THREE.Vector3(g.x, 1, g.z); }
  stationTop(i) { const d = this.stations[i].dim; return new THREE.Vector3(STATIONS[i].x, d.h + 0.4, STATIONS[i].z); }

  setHand(id) {
    if (this.handId === id) return; this.handId = id; this.hand.clear(); this.hand.visible = !!id;
    if (id) { const m = id === 'ribbon' ? shadows(spool(this.shift.stations.find((s) => this.shift.stage(s) === 'ribbon')?.pattern ?? 0)) : id === 'bow' ? bowModel(this.shift.stations.find((s) => this.shift.stage(s) === 'bow')?.pattern ?? 0, 1.1) : shadows(TOOL_MODEL[id]()); this.hand.add(m); this.hand.position.copy(this.ptr); this.hand.position.y = 0.7; }
  }
  /** Waggles the bin holding the right tool, so a wrong guess teaches something. */
  suggest(g) { if (this.tools[g.method]) this.tools[g.method].pulse = 1; this.view(g)?.react(0.7); }

  event(type, d) {
    if (!this.quiet) this.workshop.crew.event(type, d); const g = d.gift, v = g && this.view(g), sh = this.shift, st = d.station, top = () => (st !== undefined ? this.stationTop(st) : this.above(g)), scraps = (i, n, o) => { const p = STATIONS[i], c = PAPERS[sh.stations[i]?.pattern ?? 0]; this.fx.burst(p.x, 0.6, p.z, [c.base, c.ink, '#efe3c8'], n, { spread: 0.8, ...o }); };
    const card = (i, n) => { const p = STATIONS[i]; this.fx.burst(p.x, 0.55, p.z, ['#bd8a54', '#d9ab74', '#8c6238'], n, { spread: 0.9, up: 3.4, size: 0.11 }); }, sv = st !== undefined ? this.stations[st] : null, shake = (k) => (this.stage.shake = Math.max(this.stage.shake, k));
    switch (type) {
      case 'spawn': this.add(g); this.ui?.ticket(g); break;
      case 'arrive': this.sound('bell'); this.workshop.bellSwing = 1; break;
      case 'land': if (d.first) this.sound(g.id === 'cat' ? 'hiss' : g.def.audio); else this.sound(g.id === 'frog' ? 'ribbit' : 'thud'); break;
      case 'bounce': this.sound('bounce', d.force); break;
      case 'knock': if (d.force > 0.5) this.sound(d.a?.id === 'basketball' || d.b?.id === 'basketball' ? 'bounce' : 'thud', d.force); break;
      case 'nudge': this.sound('bounce'); break;
      case 'swat': this.sound('whoosh'); this.sound('bounce'); break;
      case 'toolKnocked': { const o = this.tools[d.tool]; if (o) { o.fall = 1; o.dir = Math.sign(o.bin.position.x - g.x) || 1; } this.sound('thud'); this.sound('tick'); break; }
      case 'hop': if (g.id === 'teeth') this.sound('chatter'); break;
      case 'bonk': this.sound('tick'); break;
      case 'toppled': this.sound('topple'); shake(0.35); this.fx.burst(g.x, 0.12, g.z, ['#d9cbb0', '#b79a72', '#efe3c8'], 12, { size: 0.05, up: 1.4, speed: 2, spread: 0.6 }); this.float(this.above(g), 'Timber! Get the key!'); break;
      case 'batteries': this.sound('unplug'); break;
      case 'gotUp': this.sound('warn'); this.float(this.above(g), 'It got up again', 'bad'); break;
      case 'warn': this.sound(d.kind === 'expand' ? 'warn' : { snip: 'snip', bite: 'chatter', scratch: 'hiss', untie: 'chitter' }[d.kind] || 'warn'); break;
      case 'attack': this.sound({ snip: 'snip', bite: 'chatter', scratch: 'scratch', blow: 'whoosh' }[d.kind]); break;
      case 'startle': this.sound(g.def.audio); if (g.id === 'hedgehog') this.float(this.above(g), 'Eek!'); break;
      case 'expand': this.sound(g.def.audio); if (g.id === 'umbrella') shake(0.25); break;
      case 'shrink': this.sound(d.pressed ? 'secure' : 'puff'); if (d.pressed) v?.react(0.4); break;
      case 'grab': this.sound('grab'); if (g.h.wrap === 'crate') { const free = this.stations.find((q) => sh.stations[q.i] && !sh.stations[q.i].gift); if (free) { free.begin(g, { pattern: 0 }); free.preview = g; } } break;
      case 'drop': this.sound('drop'); break;
      case 'ouch': this.sound('prick'); this.sound('ow'); shake(0.22); this.pricked = 0.5; this.fx.burst(this.ptr.x, this.ptr.y + 0.2, this.ptr.z, ['#ff5a3a', '#fff0d0'], 7, { size: 0.05, up: 2, speed: 1.6 }); this.float(this.above(g), d.kind === 'pinch' ? 'Pinched!' : 'Ouch! Hold the pot', 'bad'); break;
      case 'squirm': this.sound(g.def.audio); this.float(this.above(g), 'It is getting loose!', 'bad'); break;
      case 'slipped': this.sound(g.def.audio); this.sound('whoosh'); this.float(this.above(g), 'Wriggled free!', 'bad'); break;
      case 'neutralizing': v?.apply(d.tool, d.region); if (!['fish', 'bread', 'cookie'].includes(d.tool)) this.sound({ strap: 'buckle', band: 'snap', pad: 'puff' }[d.tool] || 'tool'); break;
      case 'secured': this.sound('secure'); if (g.def.family === 'creature') this.sound('purr'); this.fx.burst(g.x, 0.7, g.z, ['#ffe9b0', '#f1e3c6', '#e0ac3e'], 10, { size: 0.045, gravity: 3 }); this.float(this.above(g), { none: 'Good bear', switch: 'Off', latch: 'Latched', battery: 'Key out', strap: 'Buckled up', pad: 'Cosy', band: 'Snapped shut', shield: 'Covered' }[g.method] || 'Bribed', 'good'); break;
      case 'partly': this.sound('secure'); this.float(this.above(g), d.left > 1 ? `${d.left} more` : 'One more'); break;
      case 'wrongTool': this.sound('wrong'); this.suggest(g); this.float(this.above(g), WRONG[g.id] || 'Not that one', 'bad'); break;
      case 'badTiming': this.sound('boing'); v?.react(1); this.float(this.above(g), { pufferfish: 'Too big!', umbrella: 'Close it first', hedgehog: 'Too spiky!' }[g.id] || 'Not now', 'bad'); break;
      case 'crack': this.sound('crack'); this.fx.burst(g.x, 0.6, g.z, ['#dff4fc', '#a9dcee'], 14, { size: 0.08 }); if (!d.left) this.float(this.above(g), 'Thawed'); break;
      case 'wokeUp': v?.clearAcc(); this.sound(g.def.audio); this.float(this.above(g), 'Finished the snack', 'bad'); break;
      case 'placing': sv.begin(g, sh.stations[st], g.h.wrap === 'crate' ? null : v.skin(g.h.wrap === 'roll')); break;
      case 'roll': this.sound('tick'); this.sound('rustle'); break;
      case 'cut': sv.rolls.cutNow = d.r; sv.rolls.r = 0; sv.rolls.cut = 0; this.sound('slice'); break;
      case 'paperShort': this.sound('wrong'); this.float(top(), 'Too short. Pull a longer sheet', 'bad'); break;
      case 'ribbonStart': this.sound('ribbon'); break; case 'ribboned': sv.hold.ribbon = 0; this.sound('cinch'); break;
      case 'placed': this.sound(g.h.wrap === 'crate' ? 'card' : 'rustle'); this.sound('place'); break;
      case 'fold': this.sound(isCard(d.side) ? 'cardShut' : 'fold', d.side.charCodeAt(d.side.length - 1) % 4); break;
      case 'contained': this.sound('secure'); this.sound('rustle'); this.float(top(), 'Boxed!', 'good'); break;
      case 'boxShake': sv.shake = 0.6; this.sound(g.def.audio); break;
      case 'boxTear': sv.shake = 1; this.sound('cardTear'); card(st, 6); shake(0.25); this.float(top(), { cat: 'The box is losing', goose: 'Beak!', raccoon: 'It has undone the tape!', crab: 'It is cutting a door!', frog: 'It is going to jump!', hedgehog: 'Spikes!' }[g.id] || 'It wants out!', 'bad'); break;
      case 'breakout': this.sound('cardTear'); this.sound('burst'); this.sound(g.def.audio); card(st, 16); this.scraps.drop({ x: STATIONS[st].x, y: 0.45, z: STATIONS[st].z + 0.3 }, cardPieces(), 6, { size: 0.17, up: 3.2, out: 2.4 }); this.wreck(sv, g, v); shake(0.7); this.float(top(), { cat: 'The cat has resigned', hedgehog: 'Straight through the box' }[g.id] || 'It got out!', 'bad'); this.incident(); break;
      case 'punctured': this.sound('prick'); this.sound('tear'); scraps(st, 8); this.scraps.drop(this.stationSpot(st, 0.55), paperPieces(sh.stations[st].pattern), 4, { size: 0.1 }); shake(0.3); this.float(top(), g.id === 'crab' ? 'Claws through the paper!' : 'Spikes through the paper!', 'bad'); break;
      case 'unfold': case 'unwrapped': this.sound('rustle'); break;
      case 'patched': this.sound('tape'); this.float(top(), 'Patched', 'good'); break;
      case 'machine': this.sound('machine'); break;
      case 'tapeStart': this.sound('tape'); break; case 'taped': this.sound('cut'); sv.hold.tape = 0; if (d.left > 0) this.float(top(), 'Giant: one more strip'); break;
      case 'noTape': this.sound('deny'); this.float(top(), d.holder.id === 'goose' ? 'The goose has the tape' : 'The tape is stuck to the magnet', 'bad'); this.view(d.holder)?.react(1); break;
      case 'bowStart': this.sound('ribbon'); break; case 'decorated': this.sound('bow'); scraps(st, 10, { size: 0.05 }); break;
      case 'paperHeld': this.sound('held'); this.float(top(), 'Reinforced!', 'good'); scraps(st, 4); break;
      case 'paperTorn': this.sound('tear'); scraps(st, 10); if (d.cause === 'bite') this.sound('chatter'); this.scraps.drop(this.stationSpot(st, 0.6), paperPieces(sh.stations[st].pattern), { stretch: 8, blow: 7, bite: 7 }[d.cause] || 5, { size: d.cause === 'bite' ? 0.11 : 0.18, up: d.cause === 'stretch' ? 3.2 : 2 }); shake(0.4); this.float(top(), { snip: 'Snipped!', bite: 'Bitten!', scratch: 'Scratched!', blow: 'Blown open!', stretch: 'It swelled up!' }[d.cause] || 'Torn!', 'bad'); break;
      case 'burst': this.sound('tear'); this.sound(g.def.audio); scraps(st, 12, { up: 3.4 }); { const c = sv.pattern ?? 0, how = sv.parcel?.sheet && through(sv.parcel, c, g.id); if (how) this.scraps.drop(this.stationSpot(st, 0.4), paperPieces(c), how.scraps, { size: how.size, up: how.up }); this.wreck(sv, g, v); if (v && (g.id === 'jack' || g.id === 'umbrella')) v.sprung = 0.75; } shake(0.5); this.float(top(), 'It was not secured!', 'bad'); this.incident(); break;
      case 'hopOff': this.sound(g.def.audio); this.float(this.above(g), g.id === 'basketball' ? 'It rolled off' : 'Settle it down first', 'bad'); break;
      case 'leftDesk': this.sound('boing'); this.float(this.above(g), 'Gone! Back to the belt', 'bad'); this.incident(); break;
      case 'tapeTaken': this.sound(g.id === 'goose' ? 'honk' : 'hum'); this.float(this.above(g), g.id === 'goose' ? 'HONK.' : 'Clang!', 'bad'); break;
      case 'tapeBack': case 'snatch': this.sound('grab'); break; case 'shoo': this.sound('chitter'); v?.react(1); this.float(this.above(g), 'Shoo!'); break;
      case 'reopened': this.sound('ribbon'); this.sound('chitter'); scraps(st, 8); this.float(top(), d.what === 'bow' ? 'It took the bow!' : 'It is undoing the tape!', 'bad'); break;
      case 'jam': this.sound('chitter'); this.float({ x: CHUTE.x, y: 0.7, z: CHUTE.z }, 'Raccoon in the chute!', 'bad'); break; case 'jammed': this.sound('deny'); break;
      case 'delivered': this.deliver(d); break;
      case 'insured': this.float({ x: 0, y: 1.6, z: 0 }, 'Combo insured', 'good'); this.sound('held'); break; case 'comboLost': this.sound('comboLost'); break;
      case 'snack': { const m = this.machines.has('snacks'); this.sound('thwump'); if (m && v) { m.fire(g); m.aim.updateWorldMatrix(true, true); const p = m.muzzle(); v.tossed = p; this.fx.burst(p.x, p.y, p.z, ['#fff3dc', '#e8d6b8', '#ffcf6a'], 12, { size: 0.06, up: 1.6, speed: 1.6, gravity: 1.5, life: 0.5 }); shake(0.12); } break; }
      case 'brake': this.sound('brake'); this.stage.shake = 0.5; break;
      case 'event': this.sound('event'); if (d.id === 'flicker') this.workshop.flicker = d.time; break;
      case 'quota': this.sound('quota'); for (let i = 0; i < 6; i++) setTimeout(() => this.fx.burst(-2 + i * 0.95, 1.2, 0.3, CONFETTI, 22, { up: 4.5, speed: 2.2, gravity: 4, life: 1.8, size: 0.09 }), i * 110); break;
      case 'expressLate': this.float(this.above(g), 'Express missed', 'bad'); break;
    }
  }
  stationSpot(i, y) { return { x: STATIONS[i].x, y, z: STATIONS[i].z + 0.2 }; }
  /** Something inside a box just did something to it: heard, and seen in crumbs of the box itself. */
  bitten(sv, n) {
    this.sound({ peck: 'crack', thud: 'thud' }[n] || n); if (n === 'peck') this.sound('tick'); if (n === 'thud' || n === 'tape') return; const c = sv.rage?.d.cuts.at(-1), p = sv.pkg.localToWorld(V.set(c?.b.x || 0, c?.b.y || 0.4, sv.dim.d / 2)); this.fx.burst(p.x, p.y, p.z + 0.05, ['#bd8a54', '#e6c795', '#8c6238'], 4, { size: 0.04, up: 1.2, speed: 1.1, spread: 0.12 });
  }
  /** What it was in stays behind and falls apart; it leaves from exactly where it was. */
  wreck(sv, g, v) {
    const { parcel, rage } = sv, y = v?.root.position.y; if (!parcel) return; const pkg = sv.release(), w = new Wreck(this.root, pkg, parcel, g.id); w.hurt = rage; this.wrecks.push(w); if (v) v.fy += y - g.y;
  }
  incident() { if (this.quiet) return; this.days = 0; this.workshop.incident(0); }
  deliver(d) {
    const v = this.view(d.gift); v?.dispose(); this.views.delete(d.gift.uid); this.sound('swoosh'); this.workshop.leverPull = 1; const pos = this.stationTop(d.station);
    const box = this.stations[d.station].release(); if (box) this.flights.push(new Flight(this.root, box, 1, () => { this.workshop.load(d.pattern); }));
    this.float(pos, `+${d.coins}`, d.perfect ? 'coin perfect' : 'coin'); if (d.quality) this.float({ x: pos.x, y: pos.y - 0.35, z: pos.z }, `${d.quality.say}`, d.quality.score >= 70 ? 'good' : d.quality.score < 50 ? 'bad' : ''); this.sound('coin', Math.min(8, d.combo)); if (d.perfect) { this.sound('perfect'); }
    if (d.express) this.float({ ...pos, y: pos.y + 0.5 }, 'Express!', 'good'); if (d.rose) this.sound('combo', d.combo > 9 ? 3 : 1);
    this.fx.burst(pos.x, pos.y, pos.z, ['#e8b53a', '#ffd76a'], d.perfect ? 16 : 8, { size: 0.07, up: 3.4 }); if (!this.quiet) this.workshop.incident(++this.days);
  }
  icon(method) {
    const tap = method === 'tap' || BY_HAND.includes(method);
    return this.snap.canvas(`tool:${tap ? 'tap' : method}`, () => { if (!tap) return TOOL_MODEL[method](); const g = group(); put(g, geo.box(0.3, 0.34, 0.2, 0.08), 'cream'); put(g, geo.box(0.1, 0.34, 0.12, 0.04), 'cream', [-0.08, 0.3, 0]); put(g, geo.box(0.12, 0.2, 0.14, 0.04), 'cream', [0.18, 0, 0.04], [0, 0, -0.5]); put(g, geo.box(0.36, 0.12, 0.26, 0.03), 'red', [0, -0.2, 0]); return g; }, 128, { yaw: 0.3, tilt: 0.45 });
  }
  bubbleTex(method) { this.btex ??= {}; return (this.btex[method] ??= canvasTexture(128, 148, (x) => { x.fillStyle = '#fbf1da'; x.strokeStyle = '#5d3820'; x.lineWidth = 6; x.beginPath(); x.arc(64, 62, 56, 2.0, 1.14); x.lineTo(64, 142); x.closePath(); x.fill(); x.stroke(); x.drawImage(this.icon(method), 16, 12, 96, 96); })); }
  bubble(g, show) {
    let b = this.bubbles.get(g.uid);
    if (!show) { if (b) b.visible = false; return; }
    const m = g.thaw ? 'tap' : g.id === 'umbrella' && g.b.phase === 'big' ? 'tap' : g.method;
    if (!b) { b = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })); b.renderOrder = 9; b.center.set(0.5, 0); this.root.add(b); this.bubbles.set(g.uid, b); }
    if (b.m !== m) { b.m = m; b.material.map = this.bubbleTex(m); b.material.needsUpdate = true; }
    b.visible = true; this.above(g); b.position.copy(this.above(g)); b.position.y += Math.sin(performance.now() / 260) * 0.03; b.scale.set(0.5, 0.578, 1);
  }
  update(dt, { hover = null, aid = true } = {}) {
    const sh = this.shift, cam = this.stage.camera.position; if (!sh) return;
    for (const [uid, v] of this.views) {
      const g = v.g; if (g.state === S.DISPATCHED || !sh.gifts.includes(g)) { v.dispose(); this.views.delete(uid); this.bubbles.get(uid)?.removeFromParent(); this.bubbles.delete(uid); continue; }
      const sv = g.station && this.stations[g.station.i], on = sv?.parcel && g.station.gift === g;
      v.update(dt, on && !g.tween ? sv.fit(v.size) : null); if (on && !g.tween) { v.root.position.x += sv.pkg.position.x; v.root.position.y += sv.pkg.position.y; v.root.rotation.y += sv.pkg.rotation.y; } v.root.rotation.z = on && !g.tween ? sv.pkg.rotation.z : damp(v.root.rotation.z, 0, 14, dt); v.root.visible = v.root.visible && !(on && (sv.wrapped || (g.contained && sv.lid > 0.98)));
      if (v.treat) v.treat.visible = (!on || v.meal?.air > 0) && g.anim !== 'struggle' && g.state !== S.HELD;
      this.bubble(g, !this.quiet && !g.secured && (!g.def.tame || g.thaw > 0) && (g.state === S.ACTIVE || g.state === S.ON_STATION) && (hover === g || this.known(g.id) < 2 || g.thaw > 0));
    }
    for (const [uid, b] of this.bubbles) if (!this.views.has(uid)) { b.removeFromParent(); this.bubbles.delete(uid); }
    for (const sv of this.stations) {
      const st = sh.stations[sv.i]; sv.root.visible = !!st; if (!st) continue;
      if (sv.preview) { const g = sv.preview; if (st.gift === g || g.state !== S.HELD) { if (st.gift !== g) sv.release()?.removeFromParent(); sv.preview = null; } else { sv.open = 1; for (const id of Object.keys(st.gift ? {} : sv.parcel.panels)) if (isCard(id)) sv.parcel.panels[id].shape(0); sv.parcel.sheet.root.visible = false; continue; } }
      sv.update(dt, st, sh.stage(st), sh.open(st), { held: sh.tape.held, hint: aid && !this.quiet ? 1 : 0, papered: !!st.gift && sh.papered(st), rolls: { pattern: st.pattern, can: sh.canPull(st), guide: sh.level('measure') || sh.level('cutter'), loose: st.sheet && !(st.gift && !st.gift.tween && sh.papered(st)) ? sh.sheetRatio(st) : 0, busy: sv.pulling, hot: sv.hotRoll } });
    }
    this.scraps.update(dt); this.wrecks = this.wrecks.filter((w) => !w.update(dt));
    this.flights = this.flights.filter((f) => !f.update(dt));
    this.machines.update(dt, sh); this.fx.update(dt);
    // tools, some of which are currently in love with a magnet
    const mag = sh.gifts.find((g) => g.id === 'magnet' && g.state === S.ACTIVE && !g.thaw && g.b.t > 0 && !g.tween);
    for (const t of Object.values(this.tools)) {
      t.pulse = Math.max(0, t.pulse - dt * 0.8); t.fall = Math.max(0, (t.fall || 0) - dt * 0.42); const up = hover === t || this.handId === t.id ? 1 : 0; t.lift = damp(t.lift, up, 14, dt); const metal = mag && ['strap', 'shield', 'band'].includes(t.id) ? mag.pose.alert : 0;
      const dx = metal ? (mag.x - t.bin.position.x) : 0, dz = metal ? (mag.z - t.bin.position.z) : 0, d = Math.hypot(dx, dz) || 1, pull = metal * Math.min(0.32, d * 0.3);
      t.model.position.x = damp(t.model.position.x, (dx / d) * pull + (metal ? Math.sin(performance.now() / 30) * 0.012 : 0), 8, dt); t.model.position.z = damp(t.model.position.z, (dz / d) * pull, 8, dt); t.model.position.y = 0.06 + t.lift * 0.12 + Math.abs(Math.sin(t.pulse * 14)) * 0.22 * t.pulse; t.model.rotation.y = t.lift * 0.35 + Math.sin(t.pulse * 26) * 0.4 * t.pulse; t.model.scale.setScalar((this.handId === t.id ? 0.55 : 1) * (1 + t.lift * 0.1)); t.model.visible = true;
      if (t.fall > 0) { const k = 1 - t.fall, out = Math.min(1, k * 4), home = clamp((k - 0.78) / 0.22, 0, 1), e = out * (1 - home); t.model.position.x += t.dir * 0.5 * e; t.model.position.z += 0.22 * e; t.model.position.y += Math.abs(Math.sin(k * 26)) * 0.22 * Math.max(0, 1 - k * 2.4) + Math.sin(home * Math.PI) * 0.3; t.model.rotation.z = -t.dir * 1.5 * e; } else t.model.rotation.z = 0;
    }
    this.bowBin.scale.setScalar(damp(this.bowBin.scale.x, hover === 'bow' ? 1.08 : 1, 14, dt)); this.spool.scale.setScalar(damp(this.spool.scale.x, hover === 'ribbon' ? 1.08 : 1, 14, dt));
    this.tapeMotion(dt, sh);
    if (this.hand.visible) { const h = this.hand.position; h.x = damp(h.x, this.ptr.x, 24, dt); h.z = damp(h.z, this.ptr.z, 24, dt); h.y = damp(h.y, 0.62, 12, dt); this.hand.rotation.z = damp(this.hand.rotation.z, (this.ptr.x - h.x) * -1.2, 12, dt); }
  }
  /** The roll glides along the fold and turns on its own axle, exactly as far as tape has come off it. */
  tapeMotion(dt, sh) {
    const r = this.roll, wheel = r.children[0], C = 0.21, h = sh.tape.holder; let x = TAPE_HOME.x, y = 0.04, z = TAPE_HOME.z, k = 9, yaw = 0, pay = false;
    if (h) { const v = this.view(h); if (v) { v.mouth(V); x = V.x; y = V.y - 0.2; z = V.z; k = 26; } }
    else { const st = sh.stations.find((s) => s.taping && !s.autoTape), sv = st && this.stations[st.i], q = this.tapeHead || (st && sv.rollAt(st.tapes, sv.hold.u, (sv.hold.from ? -1 : 1) * (st.tapeT * 2 - 1))); if (q) { ({ x, z } = q); y = q.y - (q.stuck ? C : 0.12); yaw = q.yaw || 0; k = 34; pay = !!q.stuck; } }
    const p = r.position, ox = p.x, oy = p.y, oz = p.z; p.set(damp(p.x, x, k, dt), damp(p.y, y, k, dt), damp(p.z, z, k, dt)); r.rotation.y = damp(r.rotation.y, yaw, 14, dt);
    if (pay && this.paying) { const along = yaw ? p.y - oy : p.x - ox; wheel.rotation.z -= clamp(along, -0.2, 0.2) / 0.175; } this.paying = pay;
  }
  /** Soft ring under whatever the pointer would act on. */
  highlight(pos, radius, color, dt) {
    const m = this.ring.material; m.opacity = damp(m.opacity, pos ? 0.75 : 0, 16, dt); this.ring.visible = m.opacity > 0.02;
    if (pos) { this.ring.position.set(pos.x, pos.y ?? 0.05, pos.z); m.color.set(color || '#ffdf94'); const s = radius * (1 + Math.sin(performance.now() / 180) * 0.025); this.ring.scale.set(s, 1, s); }
  }
}
const WRONG = { teddy: 'It is fine as it is', cat: 'The cat is insulted', goose: 'The goose declines', raccoon: 'It has standards', cactus: 'Still pointy', magnet: 'Clang', teeth: 'Chomp', fan: 'Try the switch', jack: 'Push him down', crab: 'Objection!', robot: 'Does not compute', frog: 'Ribbit?', basketball: 'Boing' };
export { makeModel, dist, GIFTS, BELT };
