import type { Page } from '@playwright/test'

export const CAMERA_FLAGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']

/** Records page errors and any request that leaves the site. */
export function watch(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost') {
      problems.push(`Request to ${url.href}`)
    }
  })
  return problems
}
