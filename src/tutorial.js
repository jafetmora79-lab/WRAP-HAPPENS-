// The first delivery, taught by doing it. Each step says what to do and where to look; it advances when the simulation does.
import { STATIONS, TOOL_X, TOOL_Z, BELT, CHUTE } from './config/layout.js';
export class Tutorial {
  constructor(shift, floor, input) { Object.assign(this, { shift, floor, input }); this.done = false; shift.on('delivered', () => { this.done = true; }); }
  step() {
    const s = this.shift, g = s.gifts[0], st = s.stations[0], P = STATIONS[0];
    if (this.done) return null;
    if (!g || g.x < BELT.waits[0] - 0.4) return { text: 'Your first order is on the belt: one affectionate kitten.', at: { x: -4.6, y: 1.1, z: BELT.z } };
    const top = this.floor.above(g);
    if (!g.secured) {
      if (g.state === 'NEUTRALIZING') return { text: 'It is considering the offer.' };
      if (this.input.tool === 'fish') return { text: 'Give the fish to the cat.', at: top };
      return { text: 'It is not affectionate. Pick up the <b>fish</b>.', at: { x: TOOL_X.fish, y: 0.6, z: TOOL_Z } };
    }
    if (!st.gift) return { text: 'Bribed. Now <b>drag the cat onto the green mat</b>, or just click it.', at: top };
    const stage = s.stage(st), y = this.floor.stations[0].dim.h + 0.35;
    if (stage === 'sides') return { text: 'Hold the mouse and <b>swipe across</b> to fold each side over. Clicking works too.', at: { x: P.x + (st.flaps.L.on ? 0.8 : -0.8), y: 0.6, z: P.z } };
    if (stage === 'ends') return { text: 'Now the ends: <b>swipe up</b>, then <b>swipe down</b>.', at: { x: P.x, y: 0.6, z: P.z + (st.flaps.F.on ? -0.8 : 0.8) } };
    if (stage === 'tape') return { text: '<b>Swipe along the seam</b> to tape it shut.', at: { x: P.x, y, z: P.z } };
    if (stage === 'bow') return { text: 'Click the parcel to add a <b>bow</b>.', at: { x: P.x, y, z: P.z } };
    return { text: 'Lovely. <b>Throw it to the right</b>, down the chute.', at: { x: CHUTE.x, y: 0.7, z: CHUTE.z } };
  }
}
