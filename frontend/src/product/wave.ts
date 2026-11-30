// Project a flow surface across the viewport. Each depth band samples a
// slightly different phase, giving the troughs and crests visible thickness.
export function wavePoint(u: number, depth: number, layer: number, time: number) {
  const envelope = Math.sin(Math.PI * u) ** .65;
  const z = depth - .5;
  const x = .033 + .934 * u + z * .115 * envelope;
  const y = .51 + .17 * Math.sin(u * 10.4 + z * 2.45 + time)
    + .073 * Math.sin(u * 19.2 - z * 4.5 - time * .8) * envelope
    + z * (.13 + envelope * .34) + layer * envelope * .105 - u * .12;
  return [x, y] as const;
}
