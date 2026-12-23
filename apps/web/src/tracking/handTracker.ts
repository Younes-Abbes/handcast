import type { FromWorker, ToWorker } from './protocol'

export type HandsMessage = Extract<FromWorker, { type: 'hands' }>

/** Runs hand tracking in a worker, one frame at a time, dropping frames while busy. */
export class HandTracker {
  onHands: (message: HandsMessage) => void = () => undefined
  onError: (message: string) => void = () => undefined
  private busy = true
  private closed = false
  private readonly worker = new Worker(new URL('./hand.worker.ts', import.meta.url), {
    type: 'module',
  })

  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      const fail = (message: string) => {
        this.busy = false
        reject(new Error(message))
        this.onError(message)
      }
      this.worker.onerror = (event) => {
        fail(event.message || 'The tracking worker failed to load')
      }
      this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'error') return fail(data.message)
        this.busy = false
        if (data.type === 'ready') resolve()
        else this.onHands(data)
      }
      const assetsUrl = new URL('tracking', document.baseURI).href
      this.post({ type: 'init', assetsUrl })
    })
  }

  async track(video: HTMLVideoElement, timestamp: number) {
    if (this.busy || this.closed) return
    this.busy = true
    try {
      const frame = await createImageBitmap(video)
      if (this.closed) frame.close()
      else this.post({ type: 'frame', frame, timestamp }, [frame])
    } catch {
      // The video has no frame yet, or is stopping. The next frame will retry.
      this.busy = false
    }
  }

  close() {
    this.closed = true
    this.worker.terminate()
  }

  private post(message: ToWorker, transfer: Transferable[] = []) {
    this.worker.postMessage(message, transfer)
  }
}
