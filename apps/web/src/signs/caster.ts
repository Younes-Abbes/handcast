import { HoldGate } from './holdGate'
import { isOpenPalm, palmAnchor, type Point } from './openPalm'

export interface TrackedHand {
  label: string
  /** 21 points in video pixels. */
  points: Point[]
}

export interface Cast {
  id: string
  center: Point
  size: number
}

interface Slot {
  gate: HoldGate
  anchor: { center: Point; size: number } | null
  lastSeen: number
}

const HOLD_MS = 180
const RELEASE_MS = 200

/** Decides, per hand, whether a cast is on and where it sits. */
export class Caster {
  private readonly slots = new Map<string, Slot>()

  update(hands: readonly TrackedHand[], now: number): Cast[] {
    const seen = new Set<string>()
    for (const hand of hands) {
      // The tracker sometimes calls both hands "Left"; keep them apart.
      const id = seen.has(hand.label) ? `${hand.label}-2` : hand.label
      if (seen.has(id)) continue
      seen.add(id)

      let slot = this.slots.get(id)
      if (!slot) {
        slot = {
          gate: new HoldGate({ holdMs: HOLD_MS, releaseMs: RELEASE_MS }),
          anchor: null,
          lastSeen: now,
        }
        this.slots.set(id, slot)
      }
      slot.lastSeen = now
      slot.anchor = palmAnchor(hand.points)
      slot.gate.update(isOpenPalm(hand.points), now)
    }

    const casts: Cast[] = []
    for (const [id, slot] of this.slots) {
      if (!seen.has(id)) slot.gate.update(false, now)
      if (slot.gate.active && slot.anchor) casts.push({ id, ...slot.anchor })
      else if (now - slot.lastSeen > RELEASE_MS) this.slots.delete(id)
    }
    return casts
  }
}
