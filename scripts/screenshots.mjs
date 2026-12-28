// Retakes every glasses screenshot in the README and the store listing from sample threads.
// Look at the results before committing them: `npm run test:simulator` compares against some of these.
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { PNG } from 'pngjs'
import { openSimulator } from './simulatorSession.mjs'

const down = n => Array(n).fill('down')
/** Per page: gestures, then the file to save. Each tour starts afresh, so one screen's changes never show in another's. */
const TOURS = {
  pinned: [['list'], [...down(3), 'context_menu', 'menu']],
  'pinned#compose': [['up', 'click', 'compose']],
  'pinned#thread': [[...down(2), 'click', 'thread']],
  'pinned#table': [[...down(4), 'click', 'table']],
  'pinned#suggestion': [[...down(3), 'click', 'suggestion']],
  'pinned#approval': [['click', 'approval']],
  'pinned#question': [[...down(1), 'click', 'question'], ['click', 'down', 'click', 'down', 'click', 'multi-select'], [...down(2), 'click', 'answered']],
  'pinned#picture': [[...down(7), 'click', 'pictures'], ['click', 'picture']],
  'pinned#voice': [[...down(2), 'long_press', 'voice']],
  dashboard: [['dashboard'], ['down', 'dashboard-machine']],
  usage: [['usage'], ['click', 'usage-accounts']],
  tasks: [['tasks']],
  'thread:demo:p1': [['page']],
}
/** What a voice message is shown hearing. */
const WORDS = { 'pinned#voice': 'Good. Once it passes fifty times, open a pull request and tell me what the cause was.' }
/** The names in the store listing, in its order. */
const STORE = {
  '1-list': 'list', '2-live-thread': 'thread', '3-picture': 'picture', '4-voice': 'voice', '5-question': 'question', '6-multi-select': 'multi-select',
  '7-answered': 'answered', '8-dashboard': 'dashboard', '9-usage': 'usage', '10-thread-page': 'page', '11-usage-accounts': 'usage-accounts',
  '12-tasks': 'tasks', '13-thread-actions': 'menu', '14-table': 'table', '15-new-thread': 'compose', '16-suggested-reply': 'suggestion',
}
/** Simulators run side by side. Each draws in software, so more only slow each other down. */
const AT_ONCE = 3

async function take([tour, stops]) {
  const sim = await openSimulator(tour.split('#')[0], { words: WORDS[tour] })
  try {
    // Gestures before the app has drawn something go nowhere.
    await sim.ready()
    await delay(6000)
    for (const stop of stops) {
      for (const action of stop.slice(0, -1)) await sim.gesture(action)
      // A picture is sent in four parts, and words come one by one.
      await delay(stop.at(-1) === 'picture' || WORDS[tour] ? 6000 : 1500)
      await writeFile(`assets/screenshots/${stop.at(-1)}.png`, PNG.sync.write(await sim.frame()))
      console.log('took', stop.at(-1))
    }
  } finally {
    await sim.close()
  }
}

// All of them, or the tours that save the files named: npm run screenshots -- list picture
const wanted = process.argv.slice(2)
const known = Object.values(TOURS).flat().map(stop => stop.at(-1))
const unknown = wanted.filter(name => !known.includes(name))
if (unknown.length) throw new Error(`No screenshot called ${unknown.join(', ')}. There are ${known.join(', ')}.`)
const queue = Object.entries(TOURS).filter(([, stops]) => !wanted.length || stops.some(stop => wanted.includes(stop.at(-1))))
await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await take(queue.shift()) }))

/** As the simulator exports it: every lit pixel pure green, its brightness in the alpha channel. */
function transparent(png) {
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i + 3] = png.data[i + 1]
    png.data[i + 1] = 255
  }
  return png
}
// The README keeps the black background, which reads on any page. The store gets transparent ones.
for (const [store, name] of Object.entries(STORE)) {
  const png = PNG.sync.read(await readFile(`assets/screenshots/${name}.png`))
  await writeFile(`store/screenshots/${store}.png`, PNG.sync.write(transparent(png)))
}
