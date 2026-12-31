// The first three presents, taught by doing them with the clock stopped: the cat (feed, catch, box), the cactus (hold the pot,
// pad the spikes) and the basketball (stop it, gather round paper). A ghost hand acts out the next gesture.
import { next } from './guide.js';
import { BELT } from './config/layout.js';
import { S } from './sim/gift.js';
const TOTAL = 3;
const WRAP = {
  lid: { cat: 'Quick, <b>pull the four box flaps shut</b> while it chews.' },
  gather: { _: '<b>Drag each sheet up to the top.</b> Round things get gathered paper.' },
  sides: { cat: 'Boxed. Now <b>pull the paper up</b> round each side.', cactus: '<b>Pull the paper up</b> round each side.', _: '<b>Drag each side</b> over the top.' },
  ends: { _: 'Now <b>fold the ends in</b>.' }, neck: { _: '<b>Pinch the top</b> together.' },
  tape: { _: 'Grab the <b>tape</b> and drag it <b>all along the seam</b>. Let go to cut.' }, bow: { _: 'Set a <b>bow</b> on top.' }, ship: { _: 'Pick it up and <b>throw it down the chute</b>.' },
  patch: { _: 'Ripped! <b>Drag tape onto the tear.</b>' },
};
const FIRST = { cat: 'Your first order: one affectionate kitten.', cactus: 'Second order: a houseplant. It bites back.', basketball: 'Last practice order. It does not like sitting still.' };
export class Tutorial {
  constructor(shift, floor, input) { Object.assign(this, { shift, floor, input }); this.done = false; shift.on('delivered', () => { if (shift.stats.delivered >= TOTAL) this.done = true; }); }
  step() {
    const s = this.shift, g = s.gifts[s.gifts.length - 1], id = g?.id; if (this.done || !g) return this.done ? null : { text: 'The next order is on its way.' };
    if (g.x < BELT.waits[0] - 0.4 || g.kin) return { text: FIRST[id] || '', path: null };
    if (g.state === S.ESCAPING) return { text: 'It got out! Feed it and try again.' };
    const a = next(s, this.floor), busy = this.input.press?.kind && this.input.press.kind !== 'none', show = (text) => ({ text, path: busy ? null : a?.path, tap: a?.do === 'tap', step: a?.what + (a?.id || a?.region || '') });
    if (g.state === S.HELD) return { text: id === 'cat' ? 'Into the box!' : 'Onto the mat with it.', path: null };
    if (!a) return { text: g.state === S.NEUTRALIZING && id === 'cat' ? 'It is considering the offer.' : '' };
    if (a.what === 'tool') return show({ cat: 'It is not affectionate. <b>Drag the fish to its mouth.</b>', cactus: '<b>Drag a cushion onto each spiky part.</b> The pot is safe.', basketball: '<b>Drag a strap onto it</b> before it rolls away.' }[id]);
    if (a.what === 'place') return show({ cat: 'It is eating. <b>Pick it up and drop it in the box</b> before the fish runs out.', cactus: '<b>Hold it by the pot</b>, nowhere else, and carry it to the mat.', basketball: 'Strapped. <b>Carry it to the mat.</b>' }[id]);
    const w = WRAP[a.what]; return show(w?.[id] || w?._ || '');
  }
}
