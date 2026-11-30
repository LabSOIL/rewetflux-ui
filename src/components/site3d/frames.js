/**
 * What a frame of the scene does, from what its sources report. The sources that move over time
 * (`controls`, `flight`, `tilt`, `peel`) say whether they changed anything this frame: while one
 * did, the frame is drawn and another follows, to see whether it has settled. `requested` is an
 * outside change to show and `cut` a change the frame itself made: each is drawn once and asks
 * for no more. `hover` is a pointer move still waiting for its pick, which needs frames but no draw.
 * Returns whether to `draw` this frame and whether to run `again`.
 */
export function frameDecision({ requested = false, controls = false, flight = false, tilt = false, peel = false, cut = false, hover = false }) {
  const moving = controls || flight || tilt || peel;
  return { draw: moving || requested || cut, again: moving || hover };
}
