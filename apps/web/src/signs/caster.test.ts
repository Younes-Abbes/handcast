import { describe, expect, it } from 'vitest'
import { Caster, type TrackedHand } from './caster'
import { HoldGate } from './holdGate'
import { makeHand, transform } from './testHands'

const open = (label = 'Left', dx = 0): TrackedHand => ({ label, points: transform(makeHand(), 0, 1, dx) })
const fist = (label = 'Left'): TrackedHand => ({ label, points: makeHand({ folded: [0, 1, 2, 3] }) })

/** Feeds one frame every 33 ms and returns the casts after the last one. */
function play(caster: Caster, hands: TrackedHand[], from: number, to: number) {
  let casts = caster.update(hands, from)
  for (let t = from + 33; t <= to; t += 33) casts = caster.update(hands, t)
  return casts
}

describe('HoldGate', () => {
  it('restarts the hold after any miss', () => {
    const gate = new HoldGate({ holdMs: 100, releaseMs: 100 })
    gate.update(true, 0)
    gate.update(false, 60)
    expect(gate.update(true, 120)).toBe(false)
    expect(gate.update(true, 220)).toBe(true)
  })
})

describe('Caster', () => {
  it('casts only after the sign is held', () => {
    const caster = new Caster()
    expect(play(caster, [open()], 0, 150)).toEqual([])
    expect(play(caster, [open()], 165, 300)).toHaveLength(1)
  })

  it('survives a short tracking gap but ends when the sign does', () => {
    const caster = new Caster()
    play(caster, [open()], 0, 300)
    expect(play(caster, [], 330, 430)).toHaveLength(1)
    expect(play(caster, [open()], 450, 500)).toHaveLength(1)
    expect(play(caster, [fist()], 530, 900)).toEqual([])
  })

  it('needs a full hold again after the hand comes back', () => {
    const caster = new Caster()
    play(caster, [open()], 0, 300)
    expect(play(caster, [], 330, 800)).toEqual([])
    expect(caster.update([open()], 830)).toEqual([])
  })

  it('casts from both hands, even when the tracker gives them the same label', () => {
    const casts = play(new Caster(), [open('Left', 0), open('Left', 600)], 0, 300)
    expect(casts.map((cast) => cast.id)).toEqual(['Left', 'Left-2'])
    expect(casts[1]!.center.x - casts[0]!.center.x).toBeCloseTo(600)
  })
})
