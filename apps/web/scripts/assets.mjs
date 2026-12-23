// Puts the hand tracker next to the site, so visitors never call a third-party CDN.
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const target = new URL('public/tracking/', root)
const wasm = new URL('node_modules/@mediapipe/tasks-vision/wasm/', root)

const MODEL = {
  file: 'hand_landmarker.task',
  url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

await mkdir(target, { recursive: true })
for (const file of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  await copyFile(new URL(file, wasm), new URL(file, target))
}

const modelPath = new URL(MODEL.file, target)
const existing = await readFile(modelPath).catch(() => null)
if (!existing || sha256(existing) !== MODEL.sha256) {
  const response = await fetch(MODEL.url)
  if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (sha256(data) !== MODEL.sha256) throw new Error('Model checksum does not match')
  await writeFile(modelPath, data)
  console.log('Downloaded the hand tracking model')
}
