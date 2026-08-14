import { resolve } from 'node:path'
import { check, withApp } from './harness.mjs'

const FIXTURES = resolve('fixtures')

const total = (win) => win.locator('.tl-total').textContent()
const clipCount = (win) => win.locator('.clip').count()

await withApp(
  async ({ win, shot }) => {
    console.log('editing: setup')

    await win.waitForSelector('.file-row.video')
    await win
      .locator('.file-row.video')
      .last()
      .locator('.file-sub')
      .filter({ hasNotText: 'reading…' })
      .waitFor({ timeout: 20_000 })

    await win.locator('.file-row.video').nth(0).dblclick() // a: 10s
    await win.locator('.file-row.video').nth(1).dblclick() // b: 8s
    await win.locator('.clip').nth(1).waitFor()
    check('two clips, 18s', (await total(win)) === '/ 00:18.000')

    // ── Split ──────────────────────────────────────────────────────────────
    console.log('editing: split at the playhead')
    const scroll = await win.locator('[data-testid=timeline-scroll]').boundingBox()
    await win.mouse.click(scroll.x + 4 * 60, scroll.y + 13) // seek to 4s
    check('playhead at 4s', (await win.locator('.tl-time').textContent()) === '00:04.000')

    await win.locator('[data-testid=split]').click()
    check('split produced three clips', (await clipCount(win)) === 3)
    check(`split preserves duration (${await total(win)})`, (await total(win)) === '/ 00:18.000')

    const w0 = (await win.locator('.clip').nth(0).boundingBox()).width
    const w1 = (await win.locator('.clip').nth(1).boundingBox()).width
    check(`pieces are 4s and 6s (${w0}px, ${w1}px)`, w0 === 240 && w1 === 360)

    // Splitting on an existing cut must be refused, not create a zero clip.
    check(
      'split button disables when the playhead sits on a cut',
      await win.locator('[data-testid=split]').isDisabled(),
    )

    console.log('  shot ->', await shot('07-split'))

    // ── Keyboard split ─────────────────────────────────────────────────────
    await win.mouse.click(scroll.x + 12 * 60, scroll.y + 13) // seek to 12s
    await win.keyboard.press('s')
    check('S key splits too', (await clipCount(win)) === 4)

    // ── Delete ─────────────────────────────────────────────────────────────
    console.log('editing: delete ripples')
    await win.locator('.clip').nth(0).click() // the 4s piece
    await win.keyboard.press('Backspace')
    check('delete removed a clip', (await clipCount(win)) === 3)
    check(`delete rippled 18s → 14s (${await total(win)})`, (await total(win)) === '/ 00:14.000')

    const firstBox = await win.locator('.clip').nth(0).boundingBox()
    check(
      `no gap left at the start (x=${Math.round(firstBox.x - scroll.x)})`,
      Math.abs(firstBox.x - scroll.x) < 1.5,
    )

    // ── Undo / redo ────────────────────────────────────────────────────────
    console.log('editing: undo and redo')
    await win.keyboard.press('Meta+z')
    check(`undo restored the clip (${await total(win)})`, (await total(win)) === '/ 00:18.000')
    check('undo restored the count', (await clipCount(win)) === 4)

    await win.keyboard.press('Meta+Shift+z')
    check(`redo re-applied it (${await total(win)})`, (await total(win)) === '/ 00:14.000')

    // Undo all the way back to the empty timeline.
    for (let i = 0; i < 8; i++) await win.keyboard.press('Meta+z')
    check(
      'undo unwinds to an empty timeline',
      (await win.locator('.placeholder').count()) === 1,
    )
    check(
      'undo button disables at the start of history',
      await win.locator('[data-testid=undo]').isDisabled(),
    )

    // ── Trim ───────────────────────────────────────────────────────────────
    console.log('editing: trim by dragging an edge')
    for (let i = 0; i < 8; i++) await win.keyboard.press('Meta+Shift+z')
    await win.locator('.clip').first().waitFor()

    const before = await total(win)
    const clip = await win.locator('.clip').nth(0).boundingBox()
    // Drag the right-hand trim handle 120px (2s) to the left.
    await win.mouse.move(clip.x + clip.width - 3, clip.y + clip.height / 2)
    await win.mouse.down()
    await win.mouse.move(clip.x + clip.width - 123, clip.y + clip.height / 2, {
      steps: 12,
    })
    await win.mouse.up()

    // 120px at 60px/s is exactly 2s, and the drag is anchored to the grab
    // point, so 14s must become exactly 12s — not 12s minus the grab offset.
    const after = await total(win)
    check(`trim took exactly 2s off (${before} → ${after})`, after === '/ 00:12.000')

    const boxes = []
    for (let i = 0; i < (await clipCount(win)); i++) {
      boxes.push(await win.locator('.clip').nth(i).boundingBox())
    }
    const gaps = boxes
      .slice(1)
      .map((b, i) => b.x - (boxes[i].x + boxes[i].width))
    check(
      `trim leaves no gap (gaps ${gaps.map(Math.round).join(', ')})`,
      gaps.every((g) => Math.abs(g) < 1.5),
    )

    check(
      'a whole trim drag is one undo step',
      await (async () => {
        await win.keyboard.press('Meta+z')
        return (await total(win)) === before
      })(),
    )

    console.log('  shot ->', await shot('08-trimmed'))
  },
  { env: { VE_DIR: FIXTURES } },
)

console.log('editing passed')
