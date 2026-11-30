// Project a flow surface across the viewport. Each depth band samples a
// slightly different phase, giving the troughs and crests visible thickness.
export function wavePoint(u: number, depth: number, layer: number, time: number) {
  const envelope = Math.sin(Math.PI * u) ** .7;
  const z = depth - .5;
  const cross = z + layer * .19;
  const x = .035 + .93*u + cross*.13*envelope;
  const crest = Math.sin(u*10.7 + cross*2.6 + time);
  const fold = Math.sin(u*17.2 - cross*4.4 - time*.55);
  const y = .52 + (.115 + .10*envelope)*crest + .057*fold*envelope
    + cross*(.095 + .19*envelope) - .10*u;
  return [x, y] as const;
}
