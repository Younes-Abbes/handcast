import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { env } from 'onnxruntime-web/wasm'
import { beforeAll, describe, expect, it } from 'vitest'
import { SIGN_CLASSES, SignModel } from './signModel'

// Written by ml/src/handcast_ml/fixture.py. Python is tested against the same two files.
const fixtures = `${import.meta.dirname}/../../../../ml/fixtures`

interface Fixture {
  classes: string[]
  hands: { points: [number, number][]; probabilities: number[] }[]
}

describe('SignModel', () => {
  let model: SignModel
  let fixture: Fixture

  beforeAll(async () => {
    // Node cannot fetch the runtime by file URL as a browser fetches it by web URL.
    const runtime = fileURLToPath(import.meta.resolve('onnxruntime-web/ort-wasm-simd-threaded.wasm'))
    env.wasm.numThreads = 1
    env.wasm.wasmBinary = new Uint8Array(await readFile(runtime)).buffer
    model = await SignModel.load(await readFile(`${fixtures}/untrained.onnx`))
    fixture = JSON.parse(await readFile(`${fixtures}/expected.json`, 'utf8')) as Fixture
  })

  it('gives the same answers as Python', async () => {
    expect(fixture.classes).toEqual(SIGN_CLASSES)
    const hands = fixture.hands.map(({ points }) => points.map(([x, y]) => ({ x, y })))
    const results = await model.classify(hands)
    expect(results).toHaveLength(fixture.hands.length)
    for (const [i, { probabilities }] of fixture.hands.entries()) {
      for (const [j, name] of SIGN_CLASSES.entries()) {
        expect(results[i]![name]).toBeCloseTo(probabilities[j]!, 4)
      }
    }
  })

  it('accepts no hands and refuses incomplete ones', async () => {
    expect(await model.classify([])).toEqual([])
    await expect(model.classify([[{ x: 0, y: 0 }]])).rejects.toThrow('21 points')
  })
})
