import {actions, guard, readJson, send, fail, HttpError} from '../lib/core.mjs'

// POST /api/new | state | invite | join | move | check | reset
export default async function handler(req, res) {
  try {
    guard(req)
    const name = req.query?.action ?? new URL(req.url, 'http://x').pathname.split('/').pop()
    if (!Object.hasOwn(actions, name)) throw new HttpError(404, 'Unknown action')
    send(res, 200, await actions[name](await readJson(req)))
  } catch (err) { fail(res, err) }
}
