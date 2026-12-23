import type { DetectedHand } from '../tracking/protocol'
import type { Step } from './script'

export const CONSENT_VERSION = 1

export interface RecordedFrame {
  /** Milliseconds since the take started. Frames are not evenly spaced. */
  t: number
  /** Points are [x, y, z] in video pixels. The picture is not mirrored. */
  hands: { label: string; score: number; points: [number, number, number][] }[]
}

export interface Take {
  sign: string
  cue: string
  durationMs: number
  /** Share of frames in which enough hands were found, 0 to 1. */
  coverage: number
  /** False when tracking failed. Such takes are kept: hiding them would flatter the results. */
  usable: boolean
  frames: RecordedFrame[]
}

/** One file. Holds hand points only: no video, no sound, no name. */
export interface Session {
  format: 1
  sessionId: string
  personId: string
  practice: boolean
  consent: { version: number; at: string }
  light: string
  video: { width: number; height: number }
  takes: Take[]
}

const MIN_COVERAGE = 0.7
const MIN_FRAMES_PER_S = 3
/** After this many failed extra takes, move on instead of trapping the person. */
const MAX_FAILED = 5

export function newId(prefix: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return `${prefix}-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export const isPersonId = (text: string) => /^p-[0-9a-f]{8}$/.test(text)

export function toFrame(t: number, hands: readonly DetectedHand[]): RecordedFrame {
  const round = (value: number) => Math.round(value * 10) / 10
  return {
    t: Math.round(t),
    hands: hands.map(({ label, score, points }) => ({
      label,
      score: Math.round(score * 1000) / 1000,
      points: points.map(({ x, y, z }) => [round(x), round(y), round(z)]),
    })),
  }
}

export function makeTake(step: Step, cue: string, frames: RecordedFrame[]): Take {
  const good = frames.filter((frame) => frame.hands.length >= step.hands).length
  const coverage = frames.length ? good / frames.length : 0
  return {
    sign: step.sign,
    cue,
    durationMs: step.durationMs,
    coverage: Math.round(coverage * 100) / 100,
    usable:
      coverage >= MIN_COVERAGE && frames.length >= (step.durationMs / 1000) * MIN_FRAMES_PER_S,
    frames,
  }
}

/** Where the session stands. Worked out from the takes, so undo and resume need no extra state. */
export function nextTake(script: readonly Step[], takes: readonly Take[]) {
  for (const [index, step] of script.entries()) {
    const own = takes.filter((take) => take.sign === step.sign)
    const done = own.filter((take) => take.usable).length
    const cue = step.cues[done]
    if (cue !== undefined && own.length - done < MAX_FAILED) return { step, index, cue, done }
  }
  return null
}

export function summarise(script: readonly Step[], takes: readonly Take[]) {
  return script.map(({ sign, title, cues }) => {
    const own = takes.filter((take) => take.sign === sign)
    const usable = own.filter((take) => take.usable).length
    return { sign, title, wanted: cues.length, usable, failed: own.length - usable }
  })
}

export const fileName = ({ personId, sessionId, practice }: Session) =>
  `handcast_${practice ? 'practice_' : ''}${personId}_${sessionId}.json`
