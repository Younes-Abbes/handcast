import { InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import { LANDMARK_COUNT, type Point } from './openPalm'

/** The model's outputs, in order. The Python side has the same list in ml/src/handcast_ml/signs.py. */
export const SIGN_CLASSES = ['fist', 'palm', 'rock', 'call', 'three_gun', 'none'] as const
export type SignClass = (typeof SIGN_CLASSES)[number]

/** Runs the trained sign model. It normalises hands itself, so pass the tracker's points unchanged. */
export class SignModel {
  private readonly session: InferenceSession

  private constructor(session: InferenceSession) {
    this.session = session
  }

  static async load(file: Uint8Array) {
    return new SignModel(await InferenceSession.create(file, { executionProviders: ['wasm'] }))
  }

  /** One probability per class, for each hand. */
  async classify(hands: readonly (readonly Point[])[]): Promise<Record<SignClass, number>[]> {
    if (hands.length === 0) return []
    if (hands.some((hand) => hand.length !== LANDMARK_COUNT)) throw new Error('A hand needs 21 points')
    const points = Float32Array.from(hands.flatMap((hand) => hand.flatMap(({ x, y }) => [x, y])))
    const input = new Tensor('float32', points, [hands.length, LANDMARK_COUNT, 2])
    const { probabilities } = await this.session.run({ points: input })
    const values = probabilities!.data as Float32Array
    return hands.map((_, hand) => {
      const row = SIGN_CLASSES.map((name, i) => [name, values[hand * SIGN_CLASSES.length + i]!])
      return Object.fromEntries(row) as Record<SignClass, number>
    })
  }
}
