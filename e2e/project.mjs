import { readFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { check, withApp } from './harness.mjs'

const FIXTURES = resolve('fixtures')
const OUT_DIR = resolve('e2e/out')
const PROJECT = resolve(OUT_DIR, 'test.veproj')

mkdirSync(OUT_DIR, { recursive: true })
rmSync(PROJECT, { force: true })

await withApp(
  async ({ app, win }) => {
    console.log('project: save')

    await win.waitForSelector('.file-row.video')
    await win
      .locator('.file-row.video')
      .last()
      .locator('.file-sub')
      .filter({ hasNotText: 'reading…' })
      .waitFor({ timeout: 20_000 })

    await win.locator('.file-row.video').nth(0).dblclick()
    await win.locator('.file-row.video').nth(2).dblclick()
    await win.locator('.clip').nth(1).waitFor()

    // Trim so the saved document is not just two whole files.
    const scroll = await win.locator('[data-testid=timeline-scroll]').boundingBox()
    await win.mouse.click(scroll.x + 6 * 60, scroll.y + 13)
    await win.locator('[data-testid=split]').click()
    await win.locator('.clip').nth(0).click()
    await win.keyboard.press('Backspace')

    const expected = await win.locator('.tl-total').textContent()
    check(`edited down to ${expected}`, expected === '/ 00:10.000')

    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, PROJECT)

    await win.locator('[data-testid=save-project]').click()
    await new Promise((r) => setTimeout(r, 800))

    const saved = JSON.parse(readFileSync(PROJECT, 'utf8'))
    check('project file has a format version', saved.version === 1)
    check('project file holds the clips', saved.clips.length === 2)
    check(
      'clips carry source path and in/out',
      saved.clips.every(
        (c) => c.sourcePath.startsWith('/') && typeof c.in === 'number' && typeof c.out === 'number',
      ),
    )
    check(
      `first clip starts 6s in (in=${saved.clips[0].in})`,
      Math.abs(saved.clips[0].in - 6) < 0.001,
    )
    check('media metadata is saved alongside', Object.keys(saved.media).length === 2)

    // ── Reload into a clean document ───────────────────────────────────────
    console.log('project: open')

    // Wipe the timeline so a successful load is unambiguous.
    for (let i = 0; i < 12; i++) await win.keyboard.press('Meta+z')
    check('timeline cleared', (await win.locator('.clip').count()) === 0)

    await app.evaluate(({ dialog }, filePath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] })
    }, PROJECT)

    await win.locator('[data-testid=open-project]').click()
    await win.locator('.clip').nth(1).waitFor({ timeout: 10_000 })

    check('reload restores both clips', (await win.locator('.clip').count()) === 2)
    check(
      `reload restores the duration (${await win.locator('.tl-total').textContent()})`,
      (await win.locator('.tl-total').textContent()) === expected,
    )
    check(
      'reload resets the playhead',
      (await win.locator('.tl-time').textContent()) === '00:00.000',
    )

    // The reloaded project must be able to play — the media:// grant has to
    // be re-established for sources this session never browsed to.
    await win.waitForFunction(
      () => {
        const v = document.querySelector('video.screen.active')
        return v && v.readyState >= 2 && v.videoWidth > 0
      },
      { timeout: 15_000 },
    )
    check('reloaded clip decodes in the preview', true)

    check(
      'a reloaded project is a fresh undo history',
      await win.locator('[data-testid=undo]').isDisabled(),
    )
  },
  { env: { VE_DIR: FIXTURES } },
)

console.log('project passed')
