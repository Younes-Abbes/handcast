import { FlameRenderer } from './effects/flame'
import { drawHandPoints } from './effects/handPoints'
import { Caster, type Cast, type TrackedHand } from './signs/caster'
import { Capture } from './tracking/capture'

export interface Stats {
  hands: number
  casts: number
  trackingFps: number
  inferenceMs: number
}

export interface EngineTargets {
  video: HTMLVideoElement
  points: HTMLCanvasElement
  effects: HTMLCanvasElement
}

const STATS_EVERY_MS = 250

/** Turns tracked hands into casts and draws them. React only starts and stops it. */
export class Engine {
  showPoints = true
  onStats: (stats: Stats) => void = () => undefined
  onFailure: (error: Error) => void = () => undefined

  private readonly targets: EngineTargets
  private readonly capture: Capture
  private readonly caster = new Caster()
  private hands: TrackedHand[] = []
  private casts: Cast[] = []
  private results = 0
  private inferenceMs = 0
  private lastStats = 0
  private trackingFps = 0

  constructor(targets: EngineTargets) {
    this.targets = targets
    this.capture = new Capture(targets.video)
  }

  async start() {
    const { video, points, effects } = this.targets
    this.capture.onHands = ({ hands, inferenceMs }) => {
      this.hands = hands
      this.casts = this.caster.update(hands, performance.now())
      this.results += 1
      this.inferenceMs = inferenceMs
    }
    this.capture.onFailure = (error) => {
      this.onFailure(error)
    }
    if (!(await this.capture.open())) return

    const { videoWidth, videoHeight } = video
    points.width = videoWidth
    points.height = videoHeight
    // Fire is soft, so half resolution looks the same and keeps slow laptops smooth.
    effects.width = Math.round(videoWidth / 2)
    effects.height = Math.round(videoHeight / 2)
    const flames = new FlameRenderer(effects)
    const pointsContext = points.getContext('2d')
    if (!pointsContext) throw new Error('This browser cannot draw the hand points.')

    this.lastStats = performance.now()
    this.capture.onFrame = (now) => {
      drawHandPoints(pointsContext, this.showPoints ? this.hands : [])
      flames.render(this.casts, videoWidth, videoHeight, now)
      this.reportStats(now)
    }
    this.capture.run()
  }

  stop() {
    this.capture.stop()
  }

  private reportStats(now: number) {
    const elapsed = now - this.lastStats
    if (elapsed < STATS_EVERY_MS) return
    // Smoothed, because only a few results fit in one interval.
    this.trackingFps += ((this.results * 1000) / elapsed - this.trackingFps) * 0.3
    this.onStats({
      hands: this.hands.length,
      casts: this.casts.length,
      trackingFps: Math.round(this.trackingFps),
      inferenceMs: Math.round(this.inferenceMs),
    })
    this.results = 0
    this.lastStats = now
  }
}
