/** `H:MM:SS.mmm`, dropping the hour when the duration is under an hour. */
export function timecode(seconds: number, withMillis = true): string {
  const s = Math.max(0, seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  const ms = Math.floor((s % 1) * 1000)

  const pad = (n: number, w = 2) => String(n).padStart(w, '0')
  const base = h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`
  return withMillis ? `${base}.${pad(ms, 3)}` : base
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i++
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i]}`
}

/** e.g. `1920×1080 · 30 fps` */
export function dimensions(width: number, height: number, fps: number): string {
  return `${width}×${height} · ${Math.round(fps)} fps`
}
