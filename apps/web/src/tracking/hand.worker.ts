import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { FromWorker, ToWorker } from './protocol'

let landmarker: HandLandmarker | null = null

const send = (message: FromWorker) => {
  self.postMessage(message)
}

/**
 * On a real GPU, tracking speed stays steady even when the laptop is busy; on the CPU it does not.
 * Software-emulated graphics are the exception: there the CPU path is about three times faster.
 * Browsers do not reliably flag emulation, so check the renderer's name.
 */
function hasRealGpu() {
  const context = new OffscreenCanvas(1, 1).getContext('webgl2')
  if (!context) return false
  const info = context.getExtension('WEBGL_debug_renderer_info')
  const renderer = String(context.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER))
  context.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software|basic render/i.test(renderer)
}

async function init(assetsUrl: string) {
  const fileset = await FilesetResolver.forVisionTasks(assetsUrl, true)
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${assetsUrl}/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
    })
  if (hasRealGpu()) landmarker = await create('GPU').catch(() => null)
  landmarker ??= await create('CPU')
  send({ type: 'ready' })
}

function track(frame: ImageBitmap, timestamp: number) {
  try {
    if (!landmarker) throw new Error('Tracker received a frame before it was ready')
    const start = performance.now()
    const result = landmarker.detectForVideo(frame, timestamp)
    const inferenceMs = performance.now() - start
    const hands = result.landmarks.map((points, i) => ({
      label: result.handedness[i]?.[0]?.categoryName ?? 'Unknown',
      score: result.handedness[i]?.[0]?.score ?? 0,
      // Video pixels, not 0..1: normalised axes have different scales on a wide frame.
      points: points.map((p) => ({
        x: p.x * frame.width,
        y: p.y * frame.height,
        z: p.z * frame.width,
      })),
    }))
    send({ type: 'hands', hands, timestamp, inferenceMs })
  } finally {
    frame.close()
  }
}

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === 'init') await init(data.assetsUrl)
    else track(data.frame, data.timestamp)
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
