import { describe, expect, it } from 'vitest'
import type { Clip } from '@shared/types'
import {
  MIN_CLIP_SECONDS,
  clipAt,
  indexAtTime,
  layout,
  moveClip,
  removeClip,
  splitAt,
  startOf,
  totalDuration,
  trimClip,
} from './sequence'

const clip = (id: string, inPoint: number, outPoint: number): Clip => ({
  id,
  sourcePath: `/v/${id}.mp4`,
  in: inPoint,
  out: outPoint,
})

/** A: 0–4 (4s), B: 4–7 (3s), C: 7–12 (5s). Total 12s. */
const seq = (): Clip[] => [clip('a', 0, 4), clip('b', 10, 13), clip('c', 2, 7)]

let counter = 0
const ids = () => `new-${++counter}`

describe('layout', () => {
  it('places clips end to end with no gaps', () => {
    expect(layout(seq()).map((p) => [p.start, p.end])).toEqual([
      [0, 4],
      [4, 7],
      [7, 12],
    ])
  })

  it('uses source in/out for length, not absolute source position', () => {
    // B runs 10→13 in its source file but occupies 4→7 on the timeline.
    expect(layout(seq())[1]).toMatchObject({ start: 4, end: 7, duration: 3 })
  })

  it('handles an empty timeline', () => {
    expect(layout([])).toEqual([])
    expect(totalDuration([])).toBe(0)
  })
})

describe('clipAt', () => {
  it('maps a timeline position to a position inside the source', () => {
    // 5s on the timeline is 1s into B, which starts at 10s in its source.
    expect(clipAt(seq(), 5)).toMatchObject({ localTime: 11 })
  })

  it('gives a boundary to the clip that starts there', () => {
    expect(clipAt(seq(), 4)?.placed.clip.id).toBe('b')
    expect(clipAt(seq(), 7)?.placed.clip.id).toBe('c')
  })

  it('returns null outside the sequence', () => {
    expect(clipAt(seq(), -1)).toBeNull()
    expect(clipAt(seq(), 12)).toBeNull()
    expect(clipAt(seq(), 99)).toBeNull()
    expect(clipAt([], 0)).toBeNull()
  })
})

describe('splitAt', () => {
  it('cuts the clip under the playhead in two', () => {
    const out = splitAt(seq(), 5, ids)
    expect(out).toHaveLength(4)
    expect(out[1]).toMatchObject({ id: 'b', in: 10, out: 11 })
    expect(out[2]).toMatchObject({ in: 11, out: 13 })
  })

  it('leaves total duration unchanged', () => {
    expect(totalDuration(splitAt(seq(), 5, ids))).toBeCloseTo(12)
  })

  it('gives the right-hand piece a fresh id', () => {
    const out = splitAt(seq(), 5, ids)
    expect(out[2]!.id).not.toBe('b')
    expect(new Set(out.map((c) => c.id)).size).toBe(4)
  })

  it('refuses to make a sliver at either edge', () => {
    expect(splitAt(seq(), 4, ids)).toHaveLength(3)
    expect(splitAt(seq(), 4 + MIN_CLIP_SECONDS / 2, ids)).toHaveLength(3)
    expect(splitAt(seq(), 7 - MIN_CLIP_SECONDS / 2, ids)).toHaveLength(3)
  })

  it('is a no-op past the end', () => {
    expect(splitAt(seq(), 12, ids)).toHaveLength(3)
  })
})

describe('removeClip', () => {
  it('closes the gap behind it', () => {
    const out = removeClip(seq(), 'b')
    expect(layout(out).map((p) => [p.start, p.end])).toEqual([
      [0, 4],
      [4, 9],
    ])
  })

  it('ignores an unknown id', () => {
    expect(removeClip(seq(), 'nope')).toHaveLength(3)
  })
})

describe('moveClip', () => {
  it('reorders and re-derives positions', () => {
    const out = moveClip(seq(), 2, 0)
    expect(out.map((c) => c.id)).toEqual(['c', 'a', 'b'])
    expect(layout(out).map((p) => [p.start, p.end])).toEqual([
      [0, 5],
      [5, 9],
      [9, 12],
    ])
  })

  it('preserves total duration', () => {
    expect(totalDuration(moveClip(seq(), 0, 2))).toBeCloseTo(12)
  })

  it('is a no-op for a move to the same slot or a bad index', () => {
    expect(moveClip(seq(), 1, 1).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(moveClip(seq(), 9, 0).map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('trimClip', () => {
  it('moves the in point', () => {
    expect(trimClip(seq(), 'b', 'in', 11)[1]).toMatchObject({ in: 11, out: 13 })
  })

  it('clamps the in point below zero and past the out point', () => {
    expect(trimClip(seq(), 'a', 'in', -5)[0]!.in).toBe(0)
    expect(trimClip(seq(), 'a', 'in', 99)[0]!.in).toBeCloseTo(4 - MIN_CLIP_SECONDS)
  })

  it('clamps the out point to the source duration', () => {
    expect(trimClip(seq(), 'c', 'out', 100, 9)[2]).toMatchObject({ out: 9 })
  })

  it('will not let the out point cross the in point', () => {
    expect(trimClip(seq(), 'c', 'out', 0)[2]!.out).toBeCloseTo(2 + MIN_CLIP_SECONDS)
  })
})

describe('startOf / indexAtTime', () => {
  it('reports where a clip begins', () => {
    expect([0, 1, 2, 3].map((i) => startOf(seq(), i))).toEqual([0, 4, 7, 12])
  })

  it('picks a drop slot by clip midpoint', () => {
    expect(indexAtTime(seq(), 1)).toBe(0) // first half of A
    expect(indexAtTime(seq(), 3)).toBe(1) // second half of A
    expect(indexAtTime(seq(), 11)).toBe(3) // past C's midpoint → the end
  })
})
