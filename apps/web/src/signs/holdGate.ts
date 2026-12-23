export interface HoldGateOptions {
  /** The sign must be seen for this long before it counts. */
  holdMs: number
  /** Short tracking gaps up to this long are ignored. */
  releaseMs: number
}

/** Turns flickering per-frame detections into a stable on/off state. */
export class HoldGate {
  active = false
  private firstSeen: number | null = null
  private lastSeen = -Infinity
  private readonly options: HoldGateOptions

  constructor(options: HoldGateOptions) {
    this.options = options
  }

  update(seen: boolean, now: number): boolean {
    if (seen) {
      this.firstSeen ??= now
      this.lastSeen = now
      if (now - this.firstSeen >= this.options.holdMs) this.active = true
    } else if (this.active) {
      if (now - this.lastSeen > this.options.releaseMs) this.reset()
    } else {
      // Before a cast, any miss restarts the hold: this is what stops accidental casts.
      this.firstSeen = null
    }
    return this.active
  }

  private reset() {
    this.active = false
    this.firstSeen = null
  }
}
