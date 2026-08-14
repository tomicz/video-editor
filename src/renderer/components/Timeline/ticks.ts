/** Interval choices that read naturally as timecode. */
const STEPS = [
  0.04, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600,
]

/**
 * Smallest "nice" interval whose on-screen spacing clears `minPx`, so ruler
 * labels never collide however far the user zooms.
 */
export function tickInterval(pxPerSecond: number, minPx = 84): number {
  for (const step of STEPS) {
    if (step * pxPerSecond >= minPx) return step
  }
  return STEPS.at(-1)!
}

/** Tick positions covering `[0, duration]`, inclusive of a trailing tick. */
export function ticks(duration: number, interval: number): number[] {
  const out: number[] = []
  const count = Math.floor(duration / interval)
  for (let i = 0; i <= count; i++) out.push(i * interval)
  return out
}
