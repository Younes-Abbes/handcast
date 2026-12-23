import type { TrackedHand } from '../signs/caster'

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
] as const

export function drawHandPoints(context: CanvasRenderingContext2D, hands: readonly TrackedHand[]) {
  const { width, height } = context.canvas
  context.clearRect(0, 0, width, height)
  context.lineWidth = Math.max(1.5, width / 480)
  context.strokeStyle = 'rgba(255, 255, 255, 0.55)'
  context.fillStyle = '#ffb45c'
  for (const { points } of hands) {
    context.beginPath()
    for (const [a, b] of BONES) {
      context.moveTo(points[a]!.x, points[a]!.y)
      context.lineTo(points[b]!.x, points[b]!.y)
    }
    context.stroke()
    for (const { x, y } of points) {
      context.beginPath()
      context.arc(x, y, context.lineWidth * 1.6, 0, Math.PI * 2)
      context.fill()
    }
  }
}
