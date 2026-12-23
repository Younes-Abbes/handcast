import { describe, expect, it } from 'vitest'
import { isOpenPalm, palmAnchor } from './openPalm'
import { makeHand, transform } from './testHands'

describe('isOpenPalm', () => {
  it('accepts an open hand at any position, size and slight tilt', () => {
    expect(isOpenPalm(makeHand())).toBe(true)
    expect(isOpenPalm(transform(makeHand(), 0.4, 0.3, 500, 400))).toBe(true)
    expect(isOpenPalm(transform(makeHand(), -0.4, 3, 900, 700))).toBe(true)
  })

  it('accepts the other hand', () => {
    expect(isOpenPalm(makeHand().map(({ x, y }) => ({ x: -x, y })))).toBe(true)
  })

  it.each([0, 1, 2, 3])('rejects a hand with finger %i folded', (finger) => {
    expect(isOpenPalm(makeHand({ folded: [finger] }))).toBe(false)
  })

  it('rejects a fist, a tucked thumb and closed fingers', () => {
    expect(isOpenPalm(makeHand({ folded: [0, 1, 2, 3], thumbTucked: true }))).toBe(false)
    expect(isOpenPalm(makeHand({ thumbTucked: true }))).toBe(false)
    expect(isOpenPalm(makeHand({ together: true }))).toBe(false)
  })

  it('rejects resting hands that point sideways or down', () => {
    expect(isOpenPalm(transform(makeHand(), Math.PI / 2))).toBe(false)
    expect(isOpenPalm(transform(makeHand(), Math.PI))).toBe(false)
  })

  it('rejects an incomplete hand', () => {
    expect(isOpenPalm(makeHand().slice(0, 20))).toBe(false)
    expect(isOpenPalm([])).toBe(false)
  })
})

it('anchors effects to the middle of the palm', () => {
  expect(palmAnchor(makeHand())).toEqual({
    center: { x: -5, y: -50 },
    size: Math.hypot(10, 100),
  })
})
