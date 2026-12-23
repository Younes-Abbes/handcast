import type { TrackedHand } from '../signs/caster'

export type ToWorker =
  | { type: 'init'; assetsUrl: string }
  | { type: 'frame'; frame: ImageBitmap; timestamp: number }

export type FromWorker =
  | { type: 'ready' }
  | { type: 'hands'; hands: TrackedHand[]; timestamp: number; inferenceMs: number }
  | { type: 'error'; message: string }
