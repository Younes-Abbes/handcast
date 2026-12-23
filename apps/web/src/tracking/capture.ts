import { HandTracker, type HandsMessage } from './handTracker'

/** Owns the camera, the tracker and the frame loop. Used by the app and the recorder. */
export class Capture {
  onHands: (message: HandsMessage) => void = () => undefined
  onFrame: (now: number) => void = () => undefined
  onFailure: (error: Error) => void = () => undefined

  private readonly video: HTMLVideoElement
  private readonly tracker = new HandTracker()
  private stream: MediaStream | null = null
  private animation = 0
  private stopped = false
  private lastVideoTime = -1

  constructor(video: HTMLVideoElement) {
    this.video = video
  }

  /** Resolves to false if stop() was called while starting. */
  async open(): Promise<boolean> {
    this.tracker.onHands = (message) => {
      this.onHands(message)
    }
    // Both are slow, so run them together. allSettled lets stop() clean up either one.
    const [camera, tracking] = await Promise.allSettled([this.openCamera(), this.tracker.start()])
    if (this.stopped) return false
    if (camera.status === 'rejected') throw camera.reason
    if (tracking.status === 'rejected') {
      throw new Error('Hand tracking could not load. Check your connection and try again.', {
        cause: tracking.reason,
      })
    }
    this.tracker.onError = (message) => {
      this.onFailure(new Error('Hand tracking stopped working.', { cause: message }))
    }
    return true
  }

  run() {
    const loop = (now: number) => {
      if (this.stopped) return
      this.animation = requestAnimationFrame(loop)
      if (this.video.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.video.currentTime
        void this.tracker.track(this.video, now)
      }
      this.onFrame(now)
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
    this.video.srcObject = null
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
    this.video.srcObject = stream
    await this.video.play()
  }
}
