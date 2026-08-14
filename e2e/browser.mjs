import { resolve } from 'node:path'
import { check, withApp } from './harness.mjs'

const FIXTURES = resolve('fixtures')

await withApp(
  async ({ win, shot }) => {
    console.log('browser: file list')

    await win.waitForSelector('.file-row.video', { timeout: 10_000 })
    const rows = win.locator('.file-row.video')
    check('three fixture videos listed', (await rows.count()) === 3)

    const first = rows.first()
    check(
      'rows are sorted by name (a- first)',
      (await first.locator('.file-name').textContent()) === 'a-1080p30.mp4',
    )

    // Metadata streams in per file, so wait for the last row to resolve.
    await win
      .locator('.file-row.video')
      .last()
      .locator('.file-sub')
      .filter({ hasNotText: 'reading…' })
      .waitFor({ timeout: 20_000 })

    const sub = await first.locator('.file-sub').textContent()
    check(`ffprobe metadata shown ("${sub}")`, sub.startsWith('1920×1080 · 30 fps'))

    const dur = await first.locator('.thumb-dur').textContent()
    check(`duration shown ("${dur}")`, dur === '00:10')

    const vertical = rows.nth(2)
    const vsub = await vertical.locator('.file-sub').textContent()
    check(`vertical fixture probed ("${vsub}")`, vsub.startsWith('1080×1920'))

    // Thumbnails come through the media:// protocol — check one really decoded.
    const decoded = await first.locator('.thumb img').evaluate(
      (img) =>
        img.complete && img.naturalWidth > 0
          ? `${img.naturalWidth}x${img.naturalHeight}`
          : null,
    )
    check(`poster frame loaded over media:// (${decoded})`, decoded === '320x180')

    await first.click()
    check(
      'clicking selects a row',
      (await win.locator('.file-row.video.selected').count()) === 1,
    )

    console.log('  shot ->', await shot('02-browser'))
  },
  { env: { VE_DIR: FIXTURES } },
)

console.log('browser passed')
