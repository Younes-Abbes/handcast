import type { DetectedHand } from '../tracking/protocol'
import type { Step } from './script'
import { makeTake, toFrame, type RecordedFrame, type Take } from './session'

const READY_MS = 1400
/** Tracking results arrive late; wait this long for the last frames of a take. */
const GRACE_MS = 1000

/** Times one take: a short "get ready", then the recording itself. */
export class TakeRunner {
  private readonly step: Step
  private readonly cue: string
  private readonly startsAt: number
  private readonly endsAt: number
  private readonly frames: RecordedFrame[] = []
  private newest = -Infinity

  constructor(step: Step, cue: string, now: number) {
    this.step = step
    this.cue = cue
    this.startsAt = now + READY_MS
    this.endsAt = this.startsAt + step.durationMs
  }

  /** `timestamp` is when the camera frame was taken, not when its result arrived. */
  add(hands: readonly DetectedHand[], timestamp: number) {
    this.newest = Math.max(this.newest, timestamp)
    if (timestamp >= this.startsAt && timestamp <= this.endsAt) {
      this.frames.push(toFrame(timestamp - this.startsAt, hands))
    }
  }

  recording(now: number) {
    return now >= this.startsAt && now < this.endsAt
  }

  secondsLeft(now: number) {
    return Math.max(0, Math.ceil((this.endsAt - Math.max(now, this.startsAt)) / 1000))
  }

  /** Returns the take once all its frames are in. */
  finish(now: number): Take | null {
    if (now < this.endsAt) return null
    if (this.newest < this.endsAt && now < this.endsAt + GRACE_MS) return null
    return makeTake(this.step, this.cue, this.frames)
  }
}
