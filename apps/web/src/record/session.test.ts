import { describe, expect, it } from 'vitest'
import type { DetectedHand } from '../tracking/protocol'
import { PRACTICE_SCRIPT, SCRIPT, type Step } from './script'
import { isPersonId, makeTake, newId, nextTake, summarise, type Take } from './session'
import { TakeRunner } from './takeRunner'

const hand: DetectedHand = {
  label: 'Left',
  score: 0.98765,
  points: Array.from({ length: 21 }, (_, i) => ({ x: i + 0.123, y: i, z: -i })),
}
const step: Step = { sign: 'a', title: 'A', how: '', hands: 1, durationMs: 1000, cues: ['x', 'y'] }
const script: Step[] = [step, { ...step, sign: 'b', cues: ['z'] }]
const take = (sign: string, usable = true): Take => ({
  sign,
  usable,
  cue: '',
  durationMs: 1000,
  coverage: 1,
  frames: [],
})

/** Runs a take with one camera frame every 50 ms whose results arrive 90 ms late. */
function record(hands: (t: number) => DetectedHand[]) {
  const runner = new TakeRunner(step, 'x', 0)
  for (let now = 0; now < 10_000; now += 10) {
    const taken = now - 90
    if (taken >= 0 && taken % 50 === 0) runner.add(hands(taken), taken)
    const result = runner.finish(now)
    if (result) return result
  }
  throw new Error('The take never finished')
}

describe('TakeRunner', () => {
  it('keeps exactly the frames taken during the recording, however late they arrive', () => {
    const { frames, usable, coverage } = record(() => [hand])
    expect([frames[0]!.t, frames.at(-1)!.t, frames.length]).toEqual([0, 1000, 21])
    expect({ usable, coverage }).toEqual({ usable: true, coverage: 1 })
  })

  it('marks a take unusable when the hand is lost for too long, but keeps it', () => {
    const lost = record((t) => (t < 2000 ? [hand] : []))
    expect(lost.usable).toBe(false)
    expect(lost.frames.length).toBe(21)
  })

  it('still finishes when tracking stops completely', () => {
    const runner = new TakeRunner(step, 'x', 0)
    expect(runner.finish(3000)).toBeNull()
    expect(runner.finish(3500)).toMatchObject({ usable: false, frames: [] })
  })
})

describe('makeTake', () => {
  it('needs both hands for two-hand signs and none for normal movement', () => {
    const frames = Array.from({ length: 10 }, (_, t) => ({ t, hands: [{ label: 'L', score: 1, points: [] }] }))
    expect(makeTake({ ...step, hands: 2 }, '', frames).usable).toBe(false)
    const empty = frames.map(({ t }) => ({ t, hands: [] }))
    expect(makeTake({ ...step, hands: 0 }, '', empty).usable).toBe(true)
  })
})

describe('nextTake', () => {
  it('goes through every take, repeating failed ones', () => {
    expect(nextTake(script, [])).toMatchObject({ index: 0, cue: 'x' })
    expect(nextTake(script, [take('a'), take('a', false)])).toMatchObject({ index: 0, cue: 'y' })
    expect(nextTake(script, [take('a'), take('a')])).toMatchObject({ index: 1, cue: 'z' })
    expect(nextTake(script, [take('a'), take('a'), take('b')])).toBeNull()
  })

  it('moves on after five failures', () => {
    const failures = Array.from({ length: 5 }, () => take('a', false))
    expect(nextTake(script, failures)).toMatchObject({ index: 1 })
    expect(summarise(script, failures)[0]).toMatchObject({ usable: 0, failed: 5, wanted: 2 })
  })
})

it('makes valid person IDs', () => {
  expect(isPersonId(newId('p'))).toBe(true)
  expect(isPersonId('Sam')).toBe(false)
})

it('uses each sign once, so takes can be counted by sign', () => {
  expect(new Set(SCRIPT.map(({ sign }) => sign)).size).toBe(SCRIPT.length)
  expect(PRACTICE_SCRIPT.map(({ sign }) => sign)).toEqual(SCRIPT.map(({ sign }) => sign))
})
