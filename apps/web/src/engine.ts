import { FlameRenderer } from './effects/flame'
import { drawHandPoints } from './effects/handPoints'
import { Caster, type Cast, type TrackedHand } from './signs/caster'
import { HandTracker } from './tracking/handTracker'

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

/** Owns the camera, the tracker and the render loop. React only starts and stops it. */
export class Engine {
  showPoints = true
  onStats: (stats: Stats) => void = () => undefined
  onFailure: (error: Error) => void = () => undefined

  private readonly targets: EngineTargets
  private readonly tracker = new HandTracker()
  private readonly caster = new Caster()
  private stream: MediaStream | null = null
  private animation = 0
  private stopped = false
  private hands: TrackedHand[] = []
  private casts: Cast[] = []
  private results = 0
  private inferenceMs = 0
  private lastStats = 0
  private trackingFps = 0
  private lastVideoTime = -1

  constructor(targets: EngineTargets) {
    this.targets = targets
  }

  async start() {
    const { video, points, effects } = this.targets
    this.tracker.onHands = ({ hands, inferenceMs }) => {
      this.hands = hands
      this.casts = this.caster.update(hands, performance.now())
      this.results += 1
      this.inferenceMs = inferenceMs
    }

    // Both are slow, so run them together. allSettled lets stop() clean up either one.
    const [camera, tracking] = await Promise.allSettled([this.openCamera(), this.tracker.start()])
    if (this.stopped) return
    if (camera.status === 'rejected') throw camera.reason
    if (tracking.status === 'rejected') {
      throw new Error('Hand tracking could not load. Check your connection and try again.', {
        cause: tracking.reason,
      })
    }

    const { videoWidth, videoHeight } = video
    points.width = videoWidth
    points.height = videoHeight
    // Fire is soft, so half resolution looks the same and keeps slow laptops smooth.
    effects.width = Math.round(videoWidth / 2)
    effects.height = Math.round(videoHeight / 2)
    const flames = new FlameRenderer(effects)
    const pointsContext = points.getContext('2d')
    if (!pointsContext) throw new Error('This browser cannot draw the hand points.')

    this.tracker.onError = (message) => {
      this.onFailure(new Error('Hand tracking stopped working.', { cause: message }))
    }
    this.lastStats = performance.now()
    const loop = (now: number) => {
      if (this.stopped) return
      this.animation = requestAnimationFrame(loop)
      if (video.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = video.currentTime
        void this.tracker.track(video, now)
      }
      drawHandPoints(pointsContext, this.showPoints ? this.hands : [])
      flames.render(this.casts, videoWidth, videoHeight, now)
      this.reportStats(now)
    }
    this.animation = requestAnimationFrame(loop)
  }

  stop() {
    this.stopped = true
    cancelAnimationFrame(this.animation)
    this.tracker.close()
    this.stream?.getTracks().forEach((track) => {
      track.stop()
    })
    this.targets.video.srcObject = null
  }

  private async openCamera() {
    // Missing on plain-http pages, whatever the types say.
    const devices = navigator.mediaDevices as MediaDevices | undefined
    if (!devices) throw new Error('The camera only works on a secure (https) page.')
    const stream = await devices.getUserMedia({
      audio: false,
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
    })
    if (this.stopped) {
      stream.getTracks().forEach((track) => {
        track.stop()
      })
      return
    }
    this.stream = stream
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      this.onFailure(new Error('The camera was disconnected.'))
    })
    this.targets.video.srcObject = stream
    await this.targets.video.play()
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
