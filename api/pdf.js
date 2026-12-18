import {chromium} from 'playwright-core'
import {teacherSnapshot, guard, readJson, send, fail} from '../lib/core.mjs'

async function launch() {
  if (process.env.VERCEL) {
    const {default: sparticuz} = await import('@sparticuz/chromium')
    return chromium.launch({executablePath: await sparticuz.executablePath(), args: sparticuz.args, headless: true})
  }
  // Local: an installed Chrome, or Playwright's Chromium when CHROME_CHANNEL is empty.
  const channel = process.env.CHROME_CHANNEL ?? 'chrome'
  return chromium.launch(channel ? {channel} : {})
}

// POST /api/pdf {id, auth}: teacher-only A4 landscape export rendered by the same page code as the screen.
export default async function handler(req, res) {
  let browser
  try {
    guard(req)
    const snapshot = await teacherSnapshot(await readJson(req))
    const origin = process.env.PRINT_ORIGIN || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`
    browser = await launch()
    const page = await browser.newPage()
    await page.addInitScript(s => { window.printData = s }, snapshot)
    await page.goto(origin + '/', {waitUntil: 'load'})
    await page.waitForSelector('body[data-ready]', {timeout: 15000})
    const pdf = await page.pdf({printBackground: true, preferCSSPageSize: true})
    res.setHeader('Content-Disposition', 'attachment; filename="water-cycle.pdf"')
    send(res, 200, pdf, 'application/pdf')
  } catch (err) { fail(res, err) } finally { await browser?.close() }
}
