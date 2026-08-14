# Video Editor

A small desktop video editor: browse local videos, arrange them on a timeline,
cut them up, and export a single file.

Electron + React + TypeScript, with the system `ffmpeg` doing the actual work.

## Requirements

- Node 20+
- `ffmpeg` and `ffprobe` on `PATH` (`brew install ffmpeg`)

## Running

```bash
npm install
npm run dev                       # dev with hot reload
VE_DIR=~/Movies npm run dev       # …with a folder already open
```

`electron-vite` claims `--dir` for itself, so the flag form needs two
separators to reach the app: `npm run dev -- -- --dir=~/Movies`. The env var
is easier to remember.

If Electron's binary did not download during install (`Error: Electron uninstall`),
run `node node_modules/electron/install.js`.

## Using it

| | |
| --- | --- |
| Add a clip | double-click a video in the file list |
| Scrub | click or drag the ruler |
| Select | click a clip |
| Reorder | drag a clip along the track |
| Trim | drag a clip's left or right edge |
| Zoom | the `−`/`+` buttons, or ⌘-scroll over the timeline |

Keyboard: `space` play/pause · `S` split at playhead · `⌫` delete selected ·
`←`/`→` step one frame (`⇧` for one second) · `home`/`end` jump to the ends ·
`J`/`K`/`L` back a second / pause / play faster · `⌘Z`/`⇧⌘Z` undo/redo ·
`⌘S`/`⌘O` save/open project.

## How it works

**Clip positions are derived, never stored.** A clip is
`{sourcePath, in, out}`, and where it sits on the timeline comes from its index
in the array (`layout()` in `src/renderer/lib/sequence.ts`). Split, delete and
reorder are therefore plain array operations that cannot leave a gap or an
overlap. That module is pure and carries most of the unit tests.

**The preview uses two `<video>` elements.** One is on screen; the other holds
the next clip, already seeked to its in-point. A cut swaps their opacity.
Pointing a single element at a new `src` would flash black at every cut while
the new source fetches and decodes.

**Export always re-encodes.** Stream-copying would be near-instant but snaps
cuts to keyframes, so the exported file would not match what the preview
showed. Each segment is normalised to the output size, frame rate and sample
rate before `concat`, and segments from silent sources get generated silence —
`concat` pairs streams by position, so one missing audio stream would attach
every later segment's audio to the wrong video.

**The renderer never sees `file://`.** Local files reach it through a `media://`
protocol restricted to directories the user has actually opened, with paths
resolved through `realpath` first so `..` and symlinks cannot escape.

## Layout

```
src/
  main/       fs-service, probe, thumbnails, export, project-file, media-protocol
  preload/    the contextBridge surface — thin forwarders, no logic
  shared/     types, IPC contract, the ffmpeg argument builder (pure, tested)
  renderer/   React UI, zustand stores, sequence maths, playback engine
e2e/          Playwright-driven suites, one per feature
```

## Tests

```bash
npm run fixtures    # generate test clips (once)
npm test            # typecheck + unit + build + e2e
```

`npm run test:unit` is the fast loop: pure functions only, no Electron.

The e2e suites drive the real packaged app through Playwright's Electron
support and are the only way this UI gets verified — the native window cannot
be screenshotted without screen-recording permission. Screenshots land in
`e2e/shots/`.

Export is checked against the produced file rather than the UI's claim about
it: `ffprobe` for duration and streams, then a PSNR comparison of exported
frames against the source at the expected offsets, with a negative control
against footage that was trimmed off. Duration alone would pass even if a cut
started from the wrong frame.

## Not in this version

Single video track. No transitions, effects, titles, audio mixing or
waveforms. One poster frame per clip rather than a filmstrip. Export is
always a re-encode, H.264/AAC in MP4, via `h264_videotoolbox`.
