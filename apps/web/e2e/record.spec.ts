import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import type { Session } from '../src/record/session'
import { HANDS_VIDEO } from './fakeCamera'
import { CAMERA_FLAGS, watch } from './helpers'

test.use({
  launchOptions: { args: [...CAMERA_FLAGS, `--use-file-for-fake-video-capture=${HANDS_VIDEO}`] },
})

async function consent(page: Page) {
  const start = page.getByRole('button', { name: 'Turn on camera' })
  await expect(start).toBeDisabled()
  await page.getByLabel('Lighting').selectOption('lamp')
  await expect(start).toBeDisabled()
  await page.getByLabel('I agree').check()
  await start.click()
}

test('a practice session survives a reload, then downloads hand points only', async ({ page }) => {
  test.setTimeout(120_000)
  const problems = watch(page)
  await page.goto('./record.html?practice')
  await consent(page)

  const screen = page.locator('.recording')
  const start = page.getByRole('button', { name: 'Start', exact: true })
  await expect(start).toBeVisible({ timeout: 40_000 })
  await expect(screen).toHaveAttribute('data-sign', 'push')
  await start.click()
  await expect(screen).toHaveAttribute('data-sign', 'circle', { timeout: 15_000 })

  // Undo goes back a sign.
  await page.getByRole('button', { name: 'Undo last take' }).click()
  await expect(screen).toHaveAttribute('data-sign', 'push')
  await start.click()
  await expect(screen).toHaveAttribute('data-sign', 'circle', { timeout: 15_000 })

  await page.reload()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(start).toBeVisible({ timeout: 40_000 })
  for (const sign of ['circle', 'pull_apart', 'fist', 'palm', 'rock', 'call', 'three_gun', 'none']) {
    await expect(screen).toHaveAttribute('data-sign', sign, { timeout: 15_000 })
    await start.click()
  }

  await expect(page.getByRole('heading', { name: 'All done' })).toBeVisible({ timeout: 15_000 })
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download the file' }).click(),
  ])
  const session = JSON.parse(await readFile(await file.path(), 'utf8')) as Session
  expect(file.suggestedFilename()).toBe(
    `handcast_practice_${session.personId}_${session.sessionId}.json`,
  )
  expect(Object.keys(session).sort()).toEqual(
    ['consent', 'format', 'light', 'personId', 'practice', 'sessionId', 'takes', 'video'],
  )
  expect(session).toMatchObject({ format: 1, light: 'lamp', practice: true, video: { width: 960, height: 640 } })
  expect(session.takes.filter((take) => take.usable)).toHaveLength(9)
  const frame = session.takes[0]!.frames[0]!
  expect(frame.hands[0]!.points).toHaveLength(21)
  expect(frame.hands[0]!.points[0]).toHaveLength(3)

  await page.getByRole('button', { name: 'Back to start' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Really delete?' }).click()
  // The list only drops a recording once it is really gone, and it must stay gone.
  await expect(page.getByText('Saved on this device')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Record hand signs' })).toBeVisible()
  await expect(page.getByText('Saved on this device')).toHaveCount(0)
  expect(problems).toEqual([])
})
