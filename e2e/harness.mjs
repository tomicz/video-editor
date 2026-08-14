import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { _electron as electron } from 'playwright'

const SHOT_DIR = resolve('e2e/shots')

/**
 * Launch the *built* app (run `npm run build` first) and hand the window to a
 * scenario function. This is how UI work gets verified here — the native window
 * cannot be screenshotted without screen-recording permission, but Playwright
 * talks to the renderer directly.
 */
export async function withApp(scenario, { env = {} } = {}) {
  mkdirSync(SHOT_DIR, { recursive: true })

  const app = await electron.launch({
    args: [resolve('out/main/index.js')],
    env: { ...process.env, NODE_ENV: 'production', ...env },
  })

  const errors = []
  const win = await app.firstWindow()
  win.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  win.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })

  await win.waitForSelector('.app', { timeout: 15_000 })

  const shot = async (name) => {
    const path = resolve(SHOT_DIR, `${name}.png`)
    await win.screenshot({ path })
    return path
  }

  try {
    await scenario({ app, win, shot })
  } finally {
    await app.close()
  }

  if (errors.length) {
    throw new Error(`Renderer reported errors:\n  ${errors.join('\n  ')}`)
  }
}

/** Minimal assert so the scenarios stay dependency-free. */
export function check(label, condition) {
  if (!condition) throw new Error(`FAILED: ${label}`)
  console.log(`  ok  ${label}`)
}
