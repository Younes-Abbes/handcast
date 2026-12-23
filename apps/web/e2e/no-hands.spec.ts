import { expect, test } from '@playwright/test'
import { CAMERA_FLAGS, watch } from './helpers'

test.use({ launchOptions: { args: CAMERA_FLAGS } })

test('nothing is cast with no hand in view', async ({ page }) => {
  const problems = watch(page)
  await page.goto('./')
  await page.getByRole('button', { name: 'Turn on camera' }).click()
  const app = page.locator('main')
  await expect(app).toHaveAttribute('data-status', 'live', { timeout: 40_000 })
  // Wait until frames are really being tracked, or "no cast" would prove nothing.
  await expect(page.locator('.numbers')).toHaveText(/^[1-9]/, { timeout: 15_000 })
  await page.waitForTimeout(1500)
  await expect(app).toHaveAttribute('data-casts', '0')
  await expect(page.getByRole('status')).toHaveText('Show a hand to the camera')
  expect(problems).toEqual([])
})

test('a blocked camera explains what to do', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'))
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Turn on camera' }).click()
  await expect(page.getByRole('alert')).toContainText('Camera access is blocked')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled()
})
