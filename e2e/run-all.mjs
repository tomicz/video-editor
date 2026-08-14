import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const SUITES = ['smoke', 'browser', 'timeline', 'player', 'editing', 'export', 'project']

if (!existsSync(resolve('fixtures/a-1080p30.mp4'))) {
  console.error('Fixtures missing. Run `npm run fixtures` first.')
  process.exit(1)
}
if (!existsSync(resolve('out/main/index.js'))) {
  console.error('App not built. Run `npm run build` first.')
  process.exit(1)
}

const run = (script) =>
  new Promise((done) => {
    const child = spawn(process.execPath, [resolve('e2e', `${script}.mjs`)], {
      stdio: 'inherit',
    })
    child.on('close', (code) => done(code === 0))
  })

const failed = []
for (const suite of SUITES) {
  console.log(`\n─── ${suite} ${'─'.repeat(Math.max(0, 60 - suite.length))}`)
  if (!(await run(suite))) failed.push(suite)
}

console.log('')
if (failed.length) {
  console.error(`e2e FAILED: ${failed.join(', ')}`)
  process.exit(1)
}
console.log(`e2e passed (${SUITES.length} suites)`)
