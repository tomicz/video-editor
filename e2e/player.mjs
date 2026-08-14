import { resolve } from 'node:path'
import { check, withApp } from './harness.mjs'

const FIXTURES = resolve('fixtures')

const seconds = (tc) => {
  const [mm, rest] = tc.split(':')
  return Number(mm) * 60 + Number(rest)
}

await withApp(
  async ({ win, shot }) => {
    console.log('player: sequence playback')

    await win.waitForSelector('.file-row.video')
    await win
      .locator('.file-row.video')
      .last()
      .locator('.file-sub')
      .filter({ hasNotText: 'reading…' })
      .waitFor({ timeout: 20_000 })

    // Two clips: a (10s, 1080p30) then c (6s, vertical). 16s total.
    await win.locator('.file-row.video').nth(0).dblclick()
    await win.locator('.file-row.video').nth(2).dblclick()
    await win.locator('.clip').nth(1).waitFor()

    // The preview should paint the first frame without pressing play.
    await win.waitForFunction(
      () => {
        const v = document.querySelector('video.screen.active')
        return v && v.readyState >= 2 && v.videoWidth > 0
      },
      { timeout: 15_000 },
    )
    const dims = await win
      .locator('video.screen.active')
      .evaluate((v) => `${v.videoWidth}x${v.videoHeight}`)
    check(`first clip decoded over media:// (${dims})`, dims === '1920x1080')

    console.log('  shot ->', await shot('05-player'))

    // The standby element should already hold the *next* clip.
    const staged = await win.locator('video.screen:not(.active)').evaluate(
      (v) => v.getAttribute('src') ?? '',
    )
    check(
      'next clip is pre-staged in the standby element',
      decodeURIComponent(staged).includes('c-vertical.mp4'),
    )

    // ── Play ───────────────────────────────────────────────────────────────
    console.log('player: transport')
    await win.locator('[data-testid=play]').click()
    await win.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid=player-time]')
        return el && el.textContent !== '00:00.000'
      },
      { timeout: 5000 },
    )
    check('play advances the playhead', true)

    // The timeline playhead is driven by the same store, so it must agree.
    const t1 = seconds(await win.locator('[data-testid=player-time]').textContent())
    const tl = seconds(await win.locator('.tl-time').textContent())
    check(
      `timeline and player timecodes agree (${t1} vs ${tl})`,
      Math.abs(t1 - tl) < 0.5,
    )

    await win.locator('[data-testid=play]').click()
    const paused = await win
      .locator('video.screen.active')
      .evaluate((v) => v.paused)
    check('pause stops the element', paused)

    // ── Crossing a cut ─────────────────────────────────────────────────────
    console.log('player: crossing a cut')
    // Seek to 9.5s — inside clip a, half a second before the cut at 10s.
    await win.evaluate(() => {
      const ruler = document.querySelector('.ruler')
      const scroll = document.querySelector('[data-testid=timeline-scroll]')
      const rect = scroll.getBoundingClientRect()
      ruler.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          clientX: rect.left + 9.5 * 60,
          clientY: rect.top + 10,
        }),
      )
    })
    check(
      `seeked to 9.5s ("${await win.locator('[data-testid=player-time]').textContent()}")`,
      (await win.locator('[data-testid=player-time]').textContent()) === '00:09.500',
    )

    await win.locator('[data-testid=play]').click()
    // Wait for the engine to cross into the second clip.
    await win.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid=player-time]')
        if (!el) return false
        const [mm, rest] = el.textContent.split(':')
        return Number(mm) * 60 + Number(rest) > 10.3
      },
      { timeout: 15_000 },
    )

    const after = await win
      .locator('video.screen.active')
      .evaluate((v) => ({ w: v.videoWidth, h: v.videoHeight, paused: v.paused }))
    check(
      `playback continued into the vertical clip (${after.w}x${after.h})`,
      after.w === 1080 && after.h === 1920,
    )
    check('the new element is actually playing', !after.paused)

    console.log('  shot ->', await shot('06-player-after-cut'))

    await win.locator('[data-testid=play]').click()
  },
  { env: { VE_DIR: FIXTURES } },
)

console.log('player passed')
