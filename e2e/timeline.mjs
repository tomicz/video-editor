import { resolve } from 'node:path'
import { check, withApp } from './harness.mjs'

const FIXTURES = resolve('fixtures')

/** Add the nth video from the file list to the timeline. */
async function addClip(win, n) {
  const before = await win.locator('.clip').count()
  await win.locator('.file-row.video').nth(n).dblclick()
  await win
    .locator('.clip')
    .nth(before)
    .waitFor({ state: 'attached', timeout: 5000 })
}

const boxOf = async (locator) => {
  const b = await locator.boundingBox()
  if (!b) throw new Error('element has no box')
  return b
}

await withApp(
  async ({ win, shot }) => {
    console.log('timeline: build a sequence')

    await win.waitForSelector('.file-row.video')
    // Metadata must land before a double-click can add anything.
    await win
      .locator('.file-row.video')
      .last()
      .locator('.file-sub')
      .filter({ hasNotText: 'reading…' })
      .waitFor({ timeout: 20_000 })

    await addClip(win, 0) // a: 10s
    await addClip(win, 1) // b: 8s
    await addClip(win, 2) // c: 6s

    check('three clips on the track', (await win.locator('.clip').count()) === 3)

    const total = await win.locator('.tl-total').textContent()
    check(`total duration is 24s ("${total}")`, total === '/ 00:24.000')

    // Clips must sit end to end with no gap and no overlap.
    const boxes = []
    for (let i = 0; i < 3; i++) boxes.push(await boxOf(win.locator('.clip').nth(i)))
    const gap1 = boxes[1].x - (boxes[0].x + boxes[0].width)
    const gap2 = boxes[2].x - (boxes[1].x + boxes[1].width)
    check(`clips are butted together (gaps ${gap1}, ${gap2})`, Math.abs(gap1) < 1.5 && Math.abs(gap2) < 1.5)

    check(
      'widths are proportional to duration (10s : 8s : 6s)',
      Math.abs(boxes[0].width / boxes[2].width - 10 / 6) < 0.05,
    )

    console.log('  shot ->', await shot('03-timeline'))

    // ── Scrub ──────────────────────────────────────────────────────────────
    console.log('timeline: scrubbing')
    const scroll = await boxOf(win.locator('[data-testid=timeline-scroll]'))

    // Clicking a clip selects it and leaves the playhead alone — the same
    // split of duties as Premiere and Resolve.
    await win.locator('.clip').first().click()
    check(
      'clicking a clip selects it',
      (await win.locator('.clip.selected').count()) === 1,
    )
    check(
      'clicking a clip does not move the playhead',
      (await win.locator('.tl-time').textContent()) === '00:00.000',
    )

    // The ruler is where scrubbing happens. 300px at 60px/s is 5s.
    await win.mouse.click(scroll.x + 300, scroll.y + 13)
    const t = await win.locator('.tl-time').textContent()
    check(`clicking the ruler seeks to 5s ("${t}")`, t === '00:05.000')

    const head = await boxOf(win.locator('[data-testid=playhead]'))
    check(
      `playhead is drawn where it was clicked (${Math.round(head.x)} vs ${Math.round(scroll.x + 300)})`,
      Math.abs(head.x - (scroll.x + 300)) < 2,
    )

    // Dragging along the ruler should scrub continuously.
    await win.mouse.move(scroll.x + 300, scroll.y + 13)
    await win.mouse.down()
    await win.mouse.move(scroll.x + 600, scroll.y + 13, { steps: 10 })
    await win.mouse.up()
    check(
      `dragging scrubs to 10s ("${await win.locator('.tl-time').textContent()}")`,
      (await win.locator('.tl-time').textContent()) === '00:10.000',
    )

    // ── Reorder by dragging ────────────────────────────────────────────────
    console.log('timeline: drag to reorder')
    const first = await boxOf(win.locator('.clip').nth(0))
    const third = await boxOf(win.locator('.clip').nth(2))

    await win.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
    await win.mouse.down()
    await win.mouse.move(third.x + third.width - 4, third.y + third.height / 2, {
      steps: 12,
    })
    check(
      'a drop marker appears while dragging',
      (await win.locator('.drop-marker').count()) === 1,
    )
    await win.mouse.up()

    const widths = []
    for (let i = 0; i < 3; i++) {
      widths.push((await boxOf(win.locator('.clip').nth(i))).width)
    }
    check(
      `clip moved to the end (widths now ${widths.map(Math.round).join(', ')})`,
      widths[2] > widths[0] && widths[2] > widths[1],
    )

    const afterMove = await win.locator('.tl-total').textContent()
    check(`reorder preserves duration ("${afterMove}")`, afterMove === '/ 00:24.000')

    console.log('  shot ->', await shot('04-timeline-reordered'))
  },
  { env: { VE_DIR: FIXTURES } },
)

console.log('timeline passed')
