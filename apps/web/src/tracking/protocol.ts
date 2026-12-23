import type { TrackedHand } from '../signs/caster'

export interface DetectedHand extends TrackedHand {
  /** How sure the tracker is that this is a left or right hand. */
  score: number
  /** z is depth relative to the wrist, on roughly the same scale as x. Negative is closer. */
  points: { x: number; y: number; z: number }[]
}

export type ToWorker =
  | { type: 'init'; assetsUrl: string }
  | { type: 'frame'; frame: ImageBitmap; timestamp: number }

export type FromWorker =
  | { type: 'ready' }
  | { type: 'hands'; hands: DetectedHand[]; timestamp: number; inferenceMs: number }
  | { type: 'error'; message: string }
