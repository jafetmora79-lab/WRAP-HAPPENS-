// The first four presents, taught by doing them with the clock stopped: the teddy (carry, wrap, tape, bow, ship: nothing else to
// think about), the cat (feed, catch, box), the cactus (hold the pot, pad the spikes) and the basketball (stop it, gather paper). A ghost hand acts out the next gesture.
import { next } from './guide.js';
import { BELT } from './config/layout.js';
import { S } from './sim/gift.js';
const TOTAL = 4;
const WRAP = {
  lid: { cat: 'Quick, <b>pull the four box flaps shut</b> while it chews.' },
  gather: { _: '<b>Gather the paper up</b> to the top, one side at a time.' },
  sides: { teddy: 'It will hold still. <b>Pull the paper up</b> round each side.', cat: 'Boxed. Now <b>pull the paper up</b> round each side.', cactus: '<b>Pull the paper up</b> round each side.', _: '<b>Drag each side</b> over the top.' },
  ends: { _: 'Now <b>fold the ends in</b>.' }, neck: { teddy: '<b>Pinch the top</b> together over its ears.', _: '<b>Pinch the top</b> together.' },
  pull: { teddy: 'Presents need paper. <b>Pull a sheet off the roll</b>, toward you, up to the marks.', _: '<b>Pull the paper</b> toward you, up to the marks.' }, cut: { _: 'Now <b>slide the red cutter</b> across.' }, ribbon: { teddy: 'Take the <b>ribbon</b> and <b>drag it across</b>, side to side.', _: '<b>Drag the ribbon</b> across the parcel.' },
  tape: { _: 'Drag the <b>tape across the paper edge</b>, so it holds both sides. Let go to cut.' }, bow: { teddy: 'Drag a <b>bow</b> onto it.', _: 'Set a <b>bow</b> on top.' }, ship: { teddy: 'Done. Pick it up and <b>throw it down the chute</b>.', _: 'Pick it up and <b>throw it down the chute</b>.' },
  patch: { _: 'Ripped! <b>Drag tape onto the tear.</b>' },
};
const FIRST = { teddy: 'Your first order: one teddy bear. It will be fine.', cat: 'Second order: one affectionate kitten.', cactus: 'Third order: a houseplant. It bites back.', basketball: 'Last practice order. It does not like sitting still.' };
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
    if (a.what === 'place') return show({ teddy: '<b>Pick it up</b> and carry it to the green mat. It does not mind.', cat: 'It is eating. <b>Pick it up and drop it in the box</b> before the fish runs out.', cactus: '<b>Hold it by the pot</b>, nowhere else, and carry it to the mat.', basketball: 'Strapped. <b>Carry it to the mat.</b>' }[id]);
    const w = WRAP[a.what]; return show(w?.[id] || w?._ || '');
  }
}
