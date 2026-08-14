import { execFile } from 'node:child_process'
import { mkdirSync, rmSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { check, withApp } from './harness.mjs'

const execFileAsync = promisify(execFile)
const FIXTURES = resolve('fixtures')
const OUT_DIR = resolve('e2e/out')
const OUT = resolve(OUT_DIR, 'exported.mp4')

mkdirSync(OUT_DIR, { recursive: true })
rmSync(OUT, { force: true })

async function ffprobe(file) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format', '-show_streams',
    file,
  ])
  return JSON.parse(stdout)
}

/** Pull a single frame out at `time`, normalised to the export's frame size. */
async function frame(file, time, out) {
  await execFileAsync('ffmpeg', [
    '-v', 'error', '-y',
    '-ss', String(time),
    '-i', file,
    '-frames:v', '1',
    '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,' +
           'pad=1920:1080:(ow-iw)/2:(oh-ih)/2',
    out,
  ])
  return out
}

/**
 * Average PSNR between two stills, in dB. Identical content survives an h264
 * round trip at roughly 30dB+; different frames of the test pattern score far
 * below that, so this cleanly separates "right frame" from "wrong frame".
 */
async function psnr(a, b) {
  const { stderr } = await execFileAsync('ffmpeg', [
    '-v', 'info',
    '-i', a, '-i', b,
    '-lavfi', 'psnr',
    '-f', 'null', '-',
  ])
  const match = /average:([0-9.]+|inf)/.exec(stderr)
  if (!match) throw new Error(`could not read PSNR from:\n${stderr}`)
  return match[1] === 'inf' ? Infinity : Number(match[1])
}

await withApp(
  async ({ app, win, shot }) => {
    console.log('export: build a mixed sequence')

    await win.waitForSelector('.file-row.video')
    await win
      .locator('.file-row.video')
      .last()
      .locator('.file-sub')
      .filter({ hasNotText: 'reading…' })
      .waitFor({ timeout: 20_000 })

    // a: 10s 1080p30 with audio. b: 8s 720p25 with NO audio track.
    // Mixing them is the point — it exercises both normalisation and the
    // generated-silence path in one export.
    await win.locator('.file-row.video').nth(0).dblclick()
    await win.locator('.file-row.video').nth(1).dblclick()
    await win.locator('.clip').nth(1).waitFor()

    // Split a at 4s and drop the first piece: 6s + 8s = 14s expected.
    const scroll = await win.locator('[data-testid=timeline-scroll]').boundingBox()
    await win.mouse.click(scroll.x + 4 * 60, scroll.y + 13)
    await win.locator('[data-testid=split]').click()
    await win.locator('.clip').nth(0).click()
    await win.keyboard.press('Backspace')
    check(
      `timeline is 14s (${await win.locator('.tl-total').textContent()})`,
      (await win.locator('.tl-total').textContent()) === '/ 00:14.000',
    )

    // ── Export ─────────────────────────────────────────────────────────────
    console.log('export: run ffmpeg')

    // Stub the native save dialog in the main process rather than adding a
    // test-only code path to the app itself.
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, OUT)

    await win.locator('[data-testid=open-export]').click()
    await win.locator('[data-testid=export-dialog]').waitFor()
    console.log('  shot ->', await shot('09-export-dialog'))

    await win.locator('[data-testid=export-start]').click()

    await win.locator('[data-testid=export-done], [data-testid=export-error]').waitFor({
      timeout: 120_000,
    })

    const err = win.locator('[data-testid=export-error]')
    if (await err.count()) throw new Error(`export failed: ${await err.textContent()}`)
    check('dialog reports success', (await win.locator('[data-testid=export-done]').count()) === 1)

    console.log('  shot ->', await shot('10-export-done'))

    // ── Verify the actual file, not the UI's word for it ───────────────────
    console.log('export: inspect the output')
    check(`${OUT} exists`, statSync(OUT).size > 0)

    const info = await ffprobe(OUT)
    const duration = Number(info.format.duration)
    // One frame at 30fps is 0.033s; allow a little container rounding on top.
    check(
      `duration is 14s (${duration.toFixed(3)}s)`,
      Math.abs(duration - 14) < 0.15,
    )

    const video = info.streams.find((s) => s.codec_type === 'video')
    const audio = info.streams.find((s) => s.codec_type === 'audio')

    check('has a video stream', Boolean(video))
    check(
      `normalised to 1920x1080 (${video.width}x${video.height})`,
      video.width === 1920 && video.height === 1080,
    )
    check(`video is h264 (${video.codec_name})`, video.codec_name === 'h264')

    // The silent clip must still have produced audio, or concat would have
    // paired the wrong streams together.
    check('has an audio stream despite one silent source', Boolean(audio))
    check(`audio is aac (${audio?.codec_name})`, audio.codec_name === 'aac')
    const audioDuration = Number(audio.duration ?? duration)
    check(
      `audio spans the whole output (${audioDuration.toFixed(3)}s)`,
      Math.abs(audioDuration - 14) < 0.2,
    )

    // ── The cut points, not just the total length ──────────────────────────
    // The timeline is [a 4s→10s][b 0s→8s]. So export t=0.5 must be the same
    // picture as a at t=4.5, and export t=7 the same as b at t=1. Duration
    // alone would pass even if the export started from the wrong frame.
    console.log('export: check the cuts land on the right frames')
    const p = (n) => resolve(OUT_DIR, n)

    const inFirst = await psnr(
      await frame(OUT, 0.5, p('x-first.png')),
      await frame(resolve(FIXTURES, 'a-1080p30.mp4'), 4.5, p('s-first.png')),
    )
    check(
      `export 0.5s matches source a at 4.5s (${inFirst.toFixed(1)} dB)`,
      inFirst > 25,
    )

    const inSecond = await psnr(
      await frame(OUT, 7, p('x-second.png')),
      await frame(resolve(FIXTURES, 'b-720p25-noaudio.mp4'), 1, p('s-second.png')),
    )
    check(
      `export 7s matches source b at 1s (${inSecond.toFixed(1)} dB)`,
      inSecond > 25,
    )

    // Sanity-check the metric itself: the same comparison against a frame we
    // deliberately deleted must NOT pass, or the test proves nothing.
    const deleted = await psnr(
      await frame(OUT, 0.5, p('x-first.png')),
      await frame(resolve(FIXTURES, 'a-1080p30.mp4'), 0.5, p('s-deleted.png')),
    )
    check(
      `and does not match the trimmed-off head (${deleted.toFixed(1)} dB)`,
      deleted < 25,
    )
  },
  { env: { VE_DIR: FIXTURES } },
)

console.log('export passed')
