// End-to-end acceptance scenario from docs/plan.md, run against BASE (default: local dev server).
// Usage: npm test            (starts the dev server itself)
//        BASE=https://... node scripts/e2e.mjs   (runs against a deployment)
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {writeFile, mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const BASE = process.env.BASE || 'http://127.0.0.1:4179'
const OUT = process.env.OUT || 'test-output'
await mkdir(OUT, {recursive: true})
let server
if (!process.env.BASE) {
  server = spawn(process.execPath, ['scripts/dev.mjs'], {env: {...process.env, PORT: '4179', SUPABASE_URL: '', SUPABASE_SECRET_KEY: ''}, stdio: 'inherit'})
  await new Promise(r => setTimeout(r, 800))
}
const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL ?? 'chrome'})
const results = []
const step = async (name, fn) => {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name) }
  catch (err) { await student?.screenshot({path: OUT + "/fail-" + results.length + ".png"}).catch(()=>{}); console.log(err.stack.split("\n").slice(0,4).join("\n")); results.push(["FAIL", name, err.message]); console.log('FAIL', name, '\n   ', err.message.split('\n')[0]) }
}
const api = (path, body) => fetch(BASE + '/api/' + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
const slotText = (page, i) => page.locator(`.slot[data-slot="${i}"] > span:not(.n):not(.mark):not(.keyhint)`).first().innerText()
const answers = page => page.evaluate(() => [...document.querySelectorAll('.slot')].map(s => s.querySelector('span:not(.n):not(.mark):not(.keyhint):not(.placeholder)')?.textContent ?? null))

async function dragWord(page, word, slot) {
  await page.waitForLoadState('networkidle')
  const src = page.locator('.chip', {hasText: word})
  const from = await ((await src.count()) ? src : page.locator('.slot', {hasText: word})).boundingBox()
  const to = await page.locator(`.slot[data-slot="${slot}"]`).boundingBox()
  if (!from || !to) throw new Error(`no box for ${word}->${slot}: ${JSON.stringify({from, to})} ${await page.locator('.chip').allInnerTexts()}`)
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 10, {steps: 3})
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 8})
  await page.mouse.up()
}
async function tapWord(page, word, slot) {
  await page.locator('.chip', {hasText: word}).click()
  await page.locator(`.slot[data-slot="${slot}"]`).click()
}

const tctx = await browser.newContext({viewport: {width: 1366, height: 860}, acceptDownloads: true})
const teacher = await tctx.newPage()
const sctx = await browser.newContext({viewport: {width: 1180, height: 820}, hasTouch: true})
const student = await sctx.newPage()
const studentBodies = []
student.on('response', async r => { try { if (r.url().includes('/api/')) studentBodies.push(await r.text()) } catch {} })
let id, invite, teacherAuth, studentAuth

await step('Teacher starts an empty session', async () => {
  await teacher.goto(BASE + '/')
  await teacher.locator('[data-lesson="water-cycle"]').click()
  await teacher.waitForSelector('.diagram')
  id = new URLSearchParams((await teacher.evaluate(() => location.hash)).slice(1)).get('t')
  teacherAuth = await teacher.evaluate(i => localStorage.getItem('luma:t:' + i), id)
  assert.deepEqual(await answers(teacher), [null, null, null, null])
  await teacher.screenshot({path: OUT + '/1-teacher-empty.png'})
})
await step('Student joins without an account; link reuse in a new browser is rejected', async () => {
  await teacher.getByText('Invite student').click()
  invite = await teacher.locator('.invite input').inputValue()
  assert.match(invite, /#join=/)
  await student.goto(invite)
  await student.waitForSelector('.diagram')
  assert.ok(!(await student.evaluate(() => location.href)).includes('join='), 'invite removed from address bar')
  studentAuth = await student.evaluate(i => localStorage.getItem('luma:s:' + i), id)
  const other = await (await browser.newContext()).newPage()
  await other.goto(invite)
  await other.getByText('This invitation is no longer valid').waitFor()
})
await step('Student places 4 labels (2 wrong); teacher sees them live; check gives 2/4', async () => {
  await dragWord(student, 'Evaporation', 0)
  await tapWord(student, 'Condensation', 1)
  await dragWord(student, 'Runoff', 2)
  await tapWord(student, 'Precipitation', 3)
  await teacher.waitForFunction(() => document.querySelectorAll('.slot.filled').length === 4, null, {timeout: 5000})
  assert.deepEqual(await answers(teacher), ['Evaporation', 'Condensation', 'Runoff', 'Precipitation'])
  await teacher.getByText('Check answers').click()
  await teacher.locator('.score', {hasText: '2/4'}).waitFor()
  await student.locator('.score', {hasText: '2/4'}).waitFor({timeout: 5000})
  await teacher.getByText('Show key (only you)').click()
  await teacher.screenshot({path: OUT + '/2-teacher-checked-key.png'})
  await student.screenshot({path: OUT + '/3-student-checked.png'})
})
await step('Student never receives the key; teacher-only actions are refused with the student token', async () => {
  const leaked = studentBodies.some(b => b.includes('"key"')) || (await student.content()).includes('"key"')
  assert.ok(!leaked, 'key found in student traffic')
  for (const a of ['check', 'reset', 'pdf', 'invite']) assert.equal((await api(a, {id, auth: studentAuth})).status, 403, a)
  assert.equal((await api('state', {id, auth: 'nope'})).status, 403)
  const st = await (await api('state', {id, auth: studentAuth})).json()
  assert.ok(!('key' in st))
})
await step('After corrections the score is 4/4; after reload both see the same state', async () => {
  await dragWord(student, 'Precipitation', 2) // drag between fields: swaps with Runoff
  await teacher.waitForFunction(() => document.querySelector('.slot[data-slot="2"]')?.textContent.includes('Precipitation'), null, {timeout: 5000})
  await teacher.getByText('Check answers').click()
  await teacher.locator('.score', {hasText: '4/4'}).waitFor()
  await student.reload(); await teacher.reload()
  await student.locator('.score', {hasText: '4/4'}).waitFor()
  await teacher.locator('.score', {hasText: '4/4'}).waitFor() // the reloaded teacher page may still be loading
  assert.deepEqual(await answers(student), await answers(teacher))
  assert.deepEqual(await answers(student), ['Evaporation', 'Condensation', 'Precipitation', 'Runoff'])
})
await step('PDF export for full, partial and empty state', async () => {
  const save = async name => {
    const res = await api('pdf', {id, auth: teacherAuth})
    assert.equal(res.status, 200)
    const buf = Buffer.from(await res.arrayBuffer())
    assert.equal(buf.subarray(0, 4).toString(), '%PDF')
    await writeFile(`${OUT}/${name}.pdf`, buf)
  }
  await save('pdf-full')
  await api('move', {id, auth: studentAuth, slot: 3, value: null})
  await api('move', {id, auth: studentAuth, slot: 1, value: null})
  await save('pdf-partial')
  await api('reset', {id, auth: teacherAuth})
  await save('pdf-empty')
  const download = teacher.waitForEvent('download')
  await teacher.getByText('Download PDF').click()
  assert.equal((await download).suggestedFilename(), 'water-cycle.pdf')
})
await step('A parallel second session stays independent', async () => {
  const a = await (await api('new', {})).json()
  await api('move', {id: a.id, auth: a.auth, slot: 0, value: 2})
  await api('move', {id, auth: teacherAuth, slot: 1, value: 3})
  await api('reset', {id, auth: teacherAuth})
  const st = await (await api('state', a)).json()
  assert.deepEqual(st.answers, [2, null, null, null])
})
await step('Second exercise (plant) runs from its data definition with a distractor word', async () => {
  const p = await (await browser.newContext({viewport: {width: 1366, height: 860}})).newPage()
  await p.goto(BASE + '/')
  await p.locator('[data-lesson="plant"]').click()
  await p.waitForSelector('.diagram')
  assert.equal(await p.locator('.chip').count(), 5)
  const pid = new URLSearchParams((await p.evaluate(() => location.hash)).slice(1)).get('t')
  const pauth = await p.evaluate(i => localStorage.getItem('luma:t:' + i), pid)
  for (const [w, f] of [['Flower', 0], ['Leaf', 1], ['Stem', 2], ['Roots', 3]]) await dragWord(p, w, f)
  await p.waitForFunction(() => document.querySelectorAll('.slot.filled').length === 4)
  await p.getByText('Check answers').click()
  await p.locator('.score', {hasText: '4/4'}).waitFor()
  await p.getByText('How this exercise is built').click()
  await p.screenshot({path: OUT + '/5-plant-teacher.png', fullPage: true})
  const res = await api('pdf', {id: pid, auth: pauth})
  await writeFile(OUT + '/pdf-plant.pdf', Buffer.from(await res.arrayBuffer()))
  const st = await (await api('state', {id: pid, auth: pauth})).json()
  assert.equal(st.lesson.id, 'plant')
  assert.ok(!JSON.stringify(st.lesson).includes('"answer"'), 'answers stripped from public definition')
})
await step('Mobile layout renders the word bank under the diagram', async () => {
  const m = await (await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true})).newPage()
  await m.goto(BASE + '/')
  await m.locator('[data-lesson="water-cycle"]').click()
  await m.waitForSelector('.bank')
  const d = await m.locator('.diagram').boundingBox(), b = await m.locator('.bank').boundingBox()
  assert.ok(b.y > d.y + d.height - 1)
  await m.screenshot({path: OUT + '/4-mobile.png', fullPage: true})
})

await browser.close()
server?.kill()
const failed = results.filter(r => r[0] === 'FAIL')
console.log(`\n${results.length - failed.length}/${results.length} steps passed`)
process.exit(failed.length ? 1 : 0)
