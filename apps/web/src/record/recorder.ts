import { drawHandPoints } from '../effects/handPoints'
import { Capture } from '../tracking/capture'
import type { DetectedHand } from '../tracking/protocol'
import type { Step } from './script'
import { nextTake, type Session } from './session'
import { saveSession } from './store'
import { TakeRunner } from './takeRunner'

export interface Snapshot {
  /** brief: waiting for Start. ready: about to record. */
  mode: 'loading' | 'brief' | 'ready' | 'recording' | 'done'
  session: Session
  next: ReturnType<typeof nextTake>
  secondsLeft: number
  /** The previous take lost the hand and is being repeated. */
  lost: boolean
  slow: boolean
  saveFailed: boolean
}

const SLOW_FPS = 8

/** Runs a recording session. React only shows its snapshots. */
export class Recorder {
  onChange: (snapshot: Snapshot) => void = () => undefined
  onFailure: (error: Error) => void = () => undefined

  private readonly video: HTMLVideoElement
  private readonly canvas: HTMLCanvasElement
  private readonly script: readonly Step[]
  private readonly capture: Capture
  private snapshot: Snapshot
  private runner: TakeRunner | null = null
  private hands: DetectedHand[] = []
  private resultTimes: number[] = []

  constructor(
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    script: readonly Step[],
    session: Session,
  ) {
    this.video = video
    this.canvas = canvas
    this.script = script
    this.capture = new Capture(video)
    this.snapshot = {
      mode: 'loading',
      session,
      next: nextTake(script, session.takes),
      secondsLeft: 0,
      lost: false,
      slow: false,
      saveFailed: false,
    }
  }

  async start() {
    this.capture.onHands = ({ hands, timestamp }) => {
      this.hands = hands
      this.runner?.add(hands, timestamp)
      this.resultTimes = [...this.resultTimes.slice(-19), timestamp]
    }
    this.capture.onFailure = (error) => {
      this.onFailure(error)
    }
    if (!(await this.capture.open())) return

    const { videoWidth: width, videoHeight: height } = this.video
    this.canvas.width = width
    this.canvas.height = height
    const context = this.canvas.getContext('2d')
    if (!context) throw new Error('This browser cannot draw the hand points.')
    this.capture.onFrame = (now) => {
      drawHandPoints(context, this.hands)
      this.tick(now)
    }
    this.capture.run()
    this.update({
      mode: this.snapshot.next ? 'brief' : 'done',
      session: { ...this.snapshot.session, video: { width, height } },
    })
  }

  /** Starts the next take. Takes of the same sign then follow on their own. */
  begin() {
    const { next } = this.snapshot
    if (!next || this.runner) return
    this.runner = new TakeRunner(next.step, next.cue, performance.now())
    this.update({ mode: 'ready' })
  }

  /** Drops the take in progress. */
  pause() {
    this.runner = null
    this.update({ mode: 'brief', lost: false })
  }

  /** Removes the last take, for when the person made the wrong sign. */
  undo() {
    this.runner = null
    this.setTakes(this.snapshot.session.takes.slice(0, -1))
    this.update({ mode: 'brief', lost: false })
  }

  stop() {
    this.capture.stop()
  }

  private tick(now: number) {
    const { runner } = this
    if (!runner) return
    const take = runner.finish(now)
    if (!take) {
      this.update({
        mode: runner.recording(now) ? 'recording' : 'ready',
        secondsLeft: runner.secondsLeft(now),
      })
      return
    }

    this.runner = null
    const previous = this.snapshot.next
    this.setTakes([...this.snapshot.session.takes, take])
    this.update({ lost: !take.usable, slow: this.isSlow() })
    const { next } = this.snapshot
    if (!next) this.update({ mode: 'done' })
    else if (next.index === previous?.index && next.step.sign !== 'none') this.begin()
    else this.update({ mode: 'brief' })
  }

  private setTakes(takes: Session['takes']) {
    const session = { ...this.snapshot.session, takes }
    this.update({ session, next: nextTake(this.script, takes) })
    saveSession(session).then(
      () => {
        this.update({ saveFailed: false })
      },
      (error: unknown) => {
        console.error(error)
        this.update({ saveFailed: true })
      },
    )
  }

  private isSlow() {
    const first = this.resultTimes[0]
    const last = this.resultTimes.at(-1)
    if (first === undefined || last === undefined || last === first) return true
    return ((this.resultTimes.length - 1) * 1000) / (last - first) < SLOW_FPS
  }

  /** Called every frame, so only report real changes. */
  private update(change: Partial<Snapshot>) {
    const next = { ...this.snapshot, ...change }
    const keys = Object.keys(change) as (keyof Snapshot)[]
    if (keys.every((key) => this.snapshot[key] === next[key])) return
    this.snapshot = next
    this.onChange(next)
  }
}
