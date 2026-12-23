import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from '@playwright/test'

const media = path.join(import.meta.dirname, '.media')
export const HANDS_VIDEO = path.join(media, 'hands.mjpeg')

// MediaPipe's own test photo: two open hands. Downloaded, not committed.
const PHOTO = 'https://storage.googleapis.com/mediapipe-tasks/hand_landmarker/woman_hands.jpg'
const PHOTO_SHA256 = '70cbeb38e198c9862202e0979c21a99b40ca980d3e7b250176c85b1636a40f12'

/** Builds a fake webcam clip. Rotated a quarter turn, one open hand points up and one down. */
export default async function setup() {
  if (await readFile(HANDS_VIDEO).catch(() => null)) return
  const response = await fetch(PHOTO)
  if (!response.ok) throw new Error(`Test photo download failed: HTTP ${response.status}`)
  const photo = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(photo).digest('hex') !== PHOTO_SHA256) {
    throw new Error('The test photo changed')
  }

  const browser = await chromium.launch()
  const page = await browser.newPage()
  const rotated = await page.evaluate(async (source) => {
    const image = new Image()
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.height
    canvas.height = image.width
    const context = canvas.getContext('2d')!
    context.translate(canvas.width, 0)
    context.rotate(Math.PI / 2)
    context.drawImage(image, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.92)
  }, `data:image/jpeg;base64,${photo.toString('base64')}`)
  await browser.close()

  // Chrome accepts plain back-to-back JPEGs as video, and loops them.
  const frame = Buffer.from(rotated.split(',')[1]!, 'base64')
  await mkdir(media, { recursive: true })
  await writeFile(HANDS_VIDEO, Buffer.concat(Array.from({ length: 30 }, () => frame)))
}
