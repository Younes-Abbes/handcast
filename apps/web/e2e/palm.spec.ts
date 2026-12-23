import { expect, test } from '@playwright/test'
import { HANDS_VIDEO } from './fakeCamera'
import { CAMERA_FLAGS, watch } from './helpers'

test.use({
  launchOptions: { args: [...CAMERA_FLAGS, `--use-file-for-fake-video-capture=${HANDS_VIDEO}`] },
})

test('an open palm makes fire, and a hand pointing down does not', async ({ page }, info) => {
  const problems = watch(page)
  await page.goto('./')
  await page.getByRole('button', { name: 'Turn on camera' }).click()

  const app = page.locator('main')
  await expect(app).toHaveAttribute('data-status', 'live', { timeout: 40_000 })
  await expect(app).toHaveAttribute('data-hands', '2', { timeout: 15_000 })
  await expect(app).toHaveAttribute('data-casts', '1')
  await expect(page.getByRole('status')).toHaveText('Casting fire')
  await page.waitForTimeout(700) // Let the flame grow before the picture.
  await info.attach('fire', { body: await page.screenshot({ path: info.outputPath('fire.png') }), contentType: 'image/png' })

  await page.getByRole('button', { name: 'Stop camera' }).click()
  await expect(app).toHaveAttribute('data-status', 'idle')
  await page.getByRole('button', { name: 'Turn on camera' }).click()
  await expect(app).toHaveAttribute('data-casts', '1', { timeout: 40_000 })
  expect(problems).toEqual([])
})
