import { check, withApp } from './harness.mjs'

await withApp(async ({ win, shot }) => {
  console.log('smoke: app shell')

  check('window title is set', (await win.title()) === 'Video Editor')
  check('three-pane shell rendered', (await win.locator('.app').count()) === 1)
  check('files pane present', (await win.locator('.browser').count()) === 1)
  check('preview pane present', (await win.locator('.stage').count()) === 1)
  check('timeline pane present', (await win.locator('.timeline-pane').count()) === 1)

  const bg = await win
    .locator('body')
    .evaluate((el) => getComputedStyle(el).backgroundColor)
  check(`dark theme applied (body bg ${bg})`, bg === 'rgb(15, 16, 19)')

  console.log('  shot ->', await shot('01-shell'))
})

console.log('smoke passed')
