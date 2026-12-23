import type { Point } from './openPalm'

const KNUCKLES = [-30, -10, 10, 30]

/** A simple upright hand, 100 px from wrist to middle knuckle, wrist at (0, 0). */
export function makeHand({ folded = [] as number[], thumbTucked = false, together = false } = {}): Point[] {
  const points: Point[] = [
    { x: 0, y: 0 },
    { x: -25, y: -20 },
    { x: -45, y: -45 },
    ...(thumbTucked
      ? [{ x: -25, y: -65 }, { x: 5, y: -70 }]
      : [{ x: -65, y: -65 }, { x: -85, y: -80 }]),
  ]
  KNUCKLES.forEach((x, finger) => {
    const lean = together ? 0 : x * 0.5
    points.push({ x, y: -100 })
    points.push({ x: x + lean * 0.6, y: -140 })
    if (folded.includes(finger)) points.push({ x, y: -120 }, { x, y: -90 })
    else points.push({ x: x + lean, y: -165 }, { x: x + lean * 1.4, y: -190 })
  })
  return points
}

export function transform(hand: Point[], angle: number, scale = 1, dx = 0, dy = 0): Point[] {
  const cos = Math.cos(angle) * scale
  const sin = Math.sin(angle) * scale
  return hand.map(({ x, y }) => ({ x: x * cos - y * sin + dx, y: x * sin + y * cos + dy }))
}
