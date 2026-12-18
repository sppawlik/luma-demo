// Shared session logic for all API routes. Storage is Supabase (RPC on schema "luma")
// when SUPABASE_URL and SUPABASE_SECRET_KEY are set, otherwise an in-memory store for local dev.
import {randomBytes, timingSafeEqual} from 'node:crypto'

import waterCycle from './lessons/water-cycle.json' with {type: 'json'}
import plant from './lessons/plant.json' with {type: 'json'}

// Exercises are data: image + fields (position in % and correct answer) + word bank.
// The public part goes to every browser; the key (answers) only to the teacher.
export const lessons = Object.fromEntries([waterCycle, plant].map(l => [l.id, l]))
const DEFAULT_LESSON = 'water-cycle'
const lessonOf = row => lessons[row.lesson || DEFAULT_LESSON] || lessons[DEFAULT_LESSON]
const keyOf = l => l.fields.map(f => l.bank.indexOf(f.answer))
export function publicLesson(l) {
  const {fields, ...rest} = l
  return {...rest, fields: fields.map(({answer, ...f}) => f)}
}
const INVITE_TTL_MS = 24 * 3600e3

export const token = () => randomBytes(18).toString('hex')
export const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

const SB_URL = process.env.SUPABASE_URL, SB_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
export const usingSupabase = Boolean(SB_URL && SB_KEY)
export const publicConfig = () => usingSupabase ? {supabaseUrl: SB_URL, supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY} : {}

function sbHeaders() {
  const h = {apikey: SB_KEY, 'Content-Type': 'application/json'}
  if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY // legacy service_role JWT
  return h
}
async function rpc(fn, args) {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {method: 'POST', headers: sbHeaders(), body: JSON.stringify(args)})
  if (!res.ok) {
    const text = await res.text()
    const err = new Error(`rpc ${fn} ${res.status}: ${text}`)
    if (text.includes('luma_limit')) err.status = 429
    throw err
  }
  const text = await res.text() // luma_create returns no body
  return text ? JSON.parse(text) : null
}

// ---- storage -------------------------------------------------------------
const mem = new Map()
const store = usingSupabase ? {
  create: (room) => rpc('luma_create', {p_id: room.id, p_teacher: room.teacher_token, p_lesson: room.lesson, p_size: room.size}),
  get: (id) => rpc('luma_get', {p_id: id}),
  // Optimistic concurrency: returns the updated row, or null when the version changed meanwhile.
  update: (id, version, patch) => rpc('luma_update', {p_id: id, p_version: version, p_patch: patch})
} : {
  async create(room) {
    if (mem.size > 500) { const e = new Error('limit'); e.status = 429; throw e }
    mem.set(room.id, {id: room.id, teacher_token: room.teacher_token, lesson: room.lesson, student_token: null, invite: null, invite_exp: null, answers: Array(room.size).fill(null), checked: false, version: 1})
  },
  async get(id) { const r = mem.get(id); return r ? structuredClone(r) : null },
  async update(id, version, patch) {
    const r = mem.get(id)
    if (!r || r.version !== version) return null
    Object.assign(r, patch, {version: r.version + 1})
    return structuredClone(r)
  }
}

// ---- realtime --------------------------------------------------------------
// With Supabase, luma_update itself sends {version} on the private channel luma:<id> (see sql/002).

// ---- views -------------------------------------------------------------------
export function view(row, teacher) {
  const l = lessonOf(row), key = keyOf(l)
  return {
    lesson: publicLesson(l), words: l.bank, answers: row.answers, checked: row.checked, version: row.version, teacher,
    correct: row.checked ? row.answers.map((v, i) => v === key[i]) : null,
    ...(teacher ? {key} : {})
  }
}

export class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }

async function load(id) {
  const row = typeof id === 'string' && id.length < 100 ? await store.get(id) : null
  if (!row) throw new HttpError(410, 'Session not found')
  return row
}
function role(row, auth) {
  if (same(auth, row.teacher_token)) return 'teacher'
  if (row.student_token && same(auth, row.student_token)) return 'student'
  throw new HttpError(403, 'Not allowed')
}
// Read, change, write with retry on concurrent edits.
async function mutate(id, auth, fn) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await load(id)
    const who = role(row, auth)
    const patch = fn(row, who)
    const next = await store.update(id, row.version, patch)
    if (next) return view(next, who === 'teacher')
  }
  throw new HttpError(409, 'Busy, try again')
}
const teacherOnly = (who) => { if (who !== 'teacher') throw new HttpError(403, 'Teacher only') }

// ---- actions -------------------------------------------------------------------
export const actions = {
  async lessons() {
    return Object.values(lessons).map(l => ({id: l.id, title: l.title, task: l.task, level: l.level, minutes: l.minutes, image: l.image}))
  },
  async new({lesson = DEFAULT_LESSON} = {}) {
    if (!Object.hasOwn(lessons, lesson)) throw new HttpError(400, 'Unknown lesson')
    const room = {id: token(), teacher_token: token(), lesson, size: lessons[lesson].fields.length}
    await store.create(room)
    return {id: room.id, auth: room.teacher_token}
  },
  async state({id, auth}) {
    const row = await load(id)
    return view(row, role(row, auth) === 'teacher')
  },
  async invite({id, auth}) {
    let invite
    await mutate(id, auth, (row, who) => {
      teacherOnly(who)
      invite = token()
      return {invite, invite_exp: new Date(Date.now() + INVITE_TTL_MS).toISOString()}
    })
    return {invite}
  },
  async join({id, invite}) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const row = await load(id)
      if (!row.invite || !same(invite, row.invite) || Date.now() > Date.parse(row.invite_exp)) throw new HttpError(403, 'This invitation has already been used or has expired')
      const student = token()
      // Consuming the invite replaces any previous student token, which locks the old student out.
      const next = await store.update(id, row.version, {invite: null, invite_exp: null, student_token: student})
      if (next) return {id, auth: student}
    }
    throw new HttpError(409, 'Busy, try again')
  },
  move({id, auth, slot, value}) {
    return mutate(id, auth, (row) => {
      const l = lessonOf(row)
      if (!(Number.isInteger(slot) && slot >= 0 && slot < l.fields.length && (value === null || Number.isInteger(value) && value >= 0 && value < l.bank.length))) throw new HttpError(400, 'Bad move')
      const answers = [...row.answers]
      const prev = value === null ? -1 : answers.indexOf(value)
      if (prev >= 0) answers[prev] = answers[slot] // swap when the word was already placed
      answers[slot] = value
      return {answers, checked: false}
    })
  },
  check({id, auth}) {
    return mutate(id, auth, (row, who) => {
      teacherOnly(who)
      if (row.answers.includes(null)) throw new HttpError(409, 'Fill in all fields first')
      return {checked: !row.checked}
    })
  },
  reset({id, auth}) {
    return mutate(id, auth, (row, who) => { teacherOnly(who); return {answers: Array(lessonOf(row).fields.length).fill(null), checked: false} })
  }
}

// Teacher-only snapshot used by the PDF route.
export async function teacherSnapshot({id, auth}) {
  const row = await load(id)
  teacherOnly(role(row, auth))
  return {...view(row, true), date: new Date().toISOString()}
}

// ---- tiny HTTP helpers shared by Vercel functions and the dev server --------------
export function send(res, status, data, type = 'application/json') {
  res.statusCode = status
  res.setHeader('Content-Type', type)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.end(type === 'application/json' ? JSON.stringify(data) : data)
}
export async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}')
  let body = ''
  for await (const chunk of req) { body += chunk; if (body.length > 4096) throw new HttpError(413, 'Too large') }
  return JSON.parse(body || '{}')
}
export function guard(req) {
  if (req.method !== 'POST' || !String(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(405, 'POST JSON only')
}
export function fail(res, err) {
  const status = err.status || (err instanceof SyntaxError ? 400 : 500)
  if (status >= 500) console.error(err)
  send(res, status, {error: status >= 500 ? 'Server error' : err.message})
}
