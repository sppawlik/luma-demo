// Luma demo client: landing, teacher and student views, and the print sheet used for PDF export.
const app = document.getElementById('app')
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const icons = () => window.lucide?.createIcons()
const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch {} }
}

function toast(text) {
  const t = document.getElementById('toast')
  t.textContent = text; t.classList.add('show')
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 2600)
}

async function api(path, body) {
  const res = await fetch('/api/' + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
  if (path === 'pdf' && res.ok) return res.blob()
  const data = await res.json().catch(() => ({}))
  if (!res.ok) { const e = new Error(data.error || 'Request failed'); e.status = res.status; throw e }
  return data
}

// ---------- shared diagram component ----------
function diagram(s, {interactive = false, showKey = false, selected = null} = {}) {
  const tag = interactive ? 'button' : 'div'
  const L = s.lesson // exercise definition: image, field positions in % (same in browser and print), word bank
  const slots = L.fields.map((p, i) => {
    const v = s.answers[i]
    const cls = ['slot', v !== null && 'filled', s.correct && (s.correct[i] ? 'correct' : 'wrong'), interactive && selected !== null && 'target'].filter(Boolean).join(' ')
    const mark = s.correct ? `<span class="mark">${s.correct[i] ? OK : BAD}</span>` : ''
    const body = v === null ? `<span class="placeholder">${interactive ? 'Drop here' : '&nbsp;'}</span>` : `<span>${esc(s.words[v])}</span>${mark}`
    const remove = interactive && v !== null ? `<span class="x" data-clear="${i}" role="button" aria-label="Remove ${esc(s.words[v])}"><i data-lucide="x"></i></span>` : ''
    const key = showKey && s.key ? `<span class="keyhint">${esc(s.words[s.key[i]])}</span>` : ''
    const label = `Field ${i + 1}: ${v === null ? 'empty' : s.words[v]}`
    return `<${tag} class="${cls}" data-slot="${i}" style="left:${p.x}%;top:${p.y}%" ${interactive ? `aria-label="${esc(label)}"` : ''}><span class="n">${i + 1}</span>${body}${remove}${key}</${tag}>`
  }).join('')
  return `<div class="diagram" style="aspect-ratio:${L.aspect[0]} / ${L.aspect[1]}"><img src="${esc(L.image)}" alt="${esc(L.imageAlt)}" draggable="false">${slots}</div>`
}
// Inline SVG marks: serverless Chromium has no font with ✓/✗ glyphs, so the PDF would show empty boxes.
const OK = '<svg class="mk" viewBox="0 0 24 24" aria-label="correct"><path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const BAD = '<svg class="mk" viewBox="0 0 24 24" aria-label="wrong"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>'
const score = s => s.correct ? `${s.correct.filter(Boolean).length}/${s.correct.length}` : null

// ---------- print sheet (PDF) ----------
async function renderPrint(s) {
  document.body.classList.add('print')
  const date = new Date(s.date || Date.now()).toLocaleString('en-GB', {dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Warsaw'})
  const rows = s.answers.map((v, i) => {
    const res = s.correct ? (s.correct[i] ? `<td class="ok">${OK} correct</td>` : `<td class="bad">${BAD} wrong</td>`) : '<td>—</td>'
    return `<tr><td>${i + 1}</td><td>${v === null ? '<em>empty</em>' : esc(s.words[v])}</td>${res}<td>${esc(s.words[s.key[i]])}</td></tr>`
  }).join('')
  app.innerHTML = `<div class="sheet">
    <header><div><div class="sub">Luma · Lesson: ${esc(s.lesson.title)} · ${esc(s.lesson.level)}</div><h1>${esc(s.lesson.task)}</h1><div class="sub">${esc(date)}</div></div>
    ${s.correct ? `<div class="score">Score ${score(s)}</div>` : `<div class="sub">Not checked yet</div>`}</header>
    <div class="body">${diagram(s)}
      <div><table><thead><tr><th>#</th><th>Student answer</th><th>Result</th><th>Key</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="foot">Words: ${s.words.map(esc).join(', ')}. Generated from the live session snapshot.</p></div>
    </div></div>`
  await Promise.all([document.fonts.ready, ...[...document.images].map(img => img.decode().catch(() => {}))])
  document.body.dataset.ready = '1'
}

// ---------- landing and messages ----------
function landing() {
  const last = store.get('luma:last')
  app.innerHTML = `<div class="center wide">
    <div class="brand" style="justify-content:center;margin-bottom:18px"><i data-lucide="droplets"></i> Luma</div>
    <h1>Live lessons, one shared screen</h1>
    <p>Choose an exercise, send the student a one-time invitation link and watch their answers appear on the diagram as they work. Both exercises below are rendered by the same component from a data definition.</p>
    <div class="lessons" id="lessons"><p>Loading exercises…</p></div>
    ${last && store.get('luma:t:' + last) ? `<div><button class="btn" id="resume"><i data-lucide="rotate-ccw"></i> Continue my last lesson</button></div>` : ''}
  </div>`
  icons()
  api('lessons', {}).then(list => {
    document.getElementById('lessons').innerHTML = list.map(l => `
      <button class="lesson-card" data-lesson="${esc(l.id)}"><img src="${esc(l.image)}" alt=""><span class="t">${esc(l.title)}</span>
      <span class="m">${esc(l.task)} · ${esc(l.level)} · ${l.minutes} min</span><span class="btn primary"><i data-lucide="play"></i> Start as teacher</span></button>`).join('')
    icons()
  }).catch(err => toast(err.message))
  document.getElementById('lessons').onclick = async e => {
    const card = e.target.closest('[data-lesson]'); if (!card) return
    card.disabled = true
    try {
      const {id, auth} = await api('new', {lesson: card.dataset.lesson})
      store.set('luma:t:' + id, auth); store.set('luma:last', id)
      location.hash = 't=' + id
    } catch (err) { card.disabled = false; toast(err.message) }
  }
  const resume = document.getElementById('resume')
  if (resume) resume.onclick = () => { location.hash = 't=' + last }
}
function message(title, text) {
  app.innerHTML = `<div class="center"><div class="brand" style="justify-content:center;margin-bottom:18px"><i data-lucide="droplets"></i> Luma</div><h1>${esc(title)}</h1><p>${esc(text)}</p><a class="btn" href="/">Back to start</a></div>`
  icons()
}

// ---------- live connection: Supabase Realtime, or polling in local dev ----------
let configPromise
const config = () => configPromise ??= fetch('/api/config').then(r => r.json()).catch(() => ({}))
function loadScript(src) {
  return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s) })
}
async function connect(id, role, h) {
  const cfg = await config()
  if (!cfg.supabaseUrl) { // local dev without Supabase
    h.status('live'); h.presence(null)
    setInterval(h.refresh, 1000)
    return
  }
  if (!window.supabase) await loadScript('/vendor/supabase.js')
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {auth: {persistSession: false}})
  const channel = sb.channel('luma:' + id, {config: {private: true, presence: {key: role + '-' + Math.random().toString(36).slice(2)}}})
  channel
    .on('broadcast', {event: 'state'}, ({payload}) => h.changed(payload.version))
    .on('presence', {event: 'sync'}, () => h.presence(Object.values(channel.presenceState()).flat().map(p => p.role)))
    .subscribe(async status => {
      if (status === 'SUBSCRIBED') { h.status('live'); await channel.track({role}); h.refresh() }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') h.status('lost')
    })
}

// ---------- lesson view (teacher and student) ----------
function lesson(id, auth, role) {
  const teacher = role === 'teacher'
  let s = null, selected = null, showKey = false, conn = 'connecting', others = null, inviteLink = '', busy = false
  let pending = 0 // moves in flight: until they settle, only the last move reply may replace the optimistic state

  const refresh = () => api('state', {id, auth}).then(apply).catch(onError)
  function onError(err) {
    if (err.status === 403 || err.status === 410) {
      return message(teacher ? 'This lesson has ended' : 'This invitation is no longer valid', teacher ? 'The session was not found. Start a new lesson.' : 'Ask your teacher to send you a new invitation link.')
    }
    toast(err.message)
  }
  function apply(next, fromMove = false) {
    if (!next || (pending > 0 && !fromMove) || (s && next.version < s.version)) return
    const same = s && JSON.stringify(next.answers) === JSON.stringify(s.answers) && next.checked === s.checked
    s = {...next, key: next.key ?? s?.key}
    if (!same) render() // skip needless re-renders so taps and drags are never interrupted
  }
  async function move(slot, value) {
    if (!s) return
    const answers = [...s.answers], prev = value === null ? -1 : answers.indexOf(value)
    if (prev >= 0) answers[prev] = answers[slot]
    answers[slot] = value
    s = {...s, answers, checked: false, correct: null}; selected = null; render() // optimistic
    pending++
    try {
      const next = await api('move', {id, auth, slot, value})
      if (--pending === 0) apply(next, true) // an earlier reply would undo a later optimistic move
    } catch (err) { pending--; onError(err); refresh() }
  }

  function presenceText() {
    if (conn === 'lost') return '<span class="pill warn">Reconnecting…</span>'
    if (conn === 'connecting') return '<span class="pill">Connecting…</span>'
    if (others === null) return '<span class="pill on">Live</span>'
    const want = teacher ? 'student' : 'teacher'
    const on = others.includes(want)
    return `<span class="pill ${on ? 'on' : ''}">${teacher ? 'Student' : 'Teacher'} ${on ? 'online' : 'offline'}</span>`
  }

  function render() {
    if (!s) return
    const placed = new Set(s.answers.filter(v => v !== null))
    const chips = s.words.map((w, i) => placed.has(i) ? '' : `<button class="chip ${selected === i ? 'selected' : ''}" data-word="${i}">${esc(w)}</button>`).join('')
    const full = !s.answers.includes(null)
    app.innerHTML = `
      <div class="topbar">
        <div class="brand"><i data-lucide="droplets"></i> Luma</div>
        <div class="role">${teacher ? 'Teacher view' : 'Student view'}</div>
        <div class="spacer"></div>
        ${presenceText()}
        ${teacher ? `<button class="btn primary" data-act="invite"><i data-lucide="user-plus"></i> Invite student</button>` : ''}
      </div>
      <div class="layout">
        <aside class="side">
          <div class="eyebrow">Lesson</div>
          <h2>${esc(s.lesson.title)}</h2>
          <div class="meta">English · ${esc(s.lesson.level)} · 1:1 · about ${s.lesson.minutes} min</div>
          <ol><li class="active"><span class="num">1</span> ${esc(s.lesson.task)}</li></ol>
        </aside>
        <main class="main">
          <div class="task-head">
            <div><h1>${esc(s.lesson.task)}</h1><p>${esc(s.lesson.instruction)}</p></div>
            ${s.correct ? `<div class="score">Score ${score(s)}</div>` : ''}
          </div>
          <div class="workspace">
            ${diagram(s, {interactive: true, showKey: teacher && showKey, selected})}
            <div class="bank" data-bank><h3>Word bank</h3>${chips || '<div class="empty">All words are placed. Drag a word back here to remove it.</div>'}</div>
          </div>
          ${teacher ? `
            <div class="toolbar">
              <button class="btn primary" data-act="check" ${full ? '' : 'disabled title="Fill in all fields first"'}><i data-lucide="${s.checked ? 'eye-off' : 'check-check'}"></i> ${s.checked ? 'Hide results' : 'Check answers'}</button>
              <button class="btn ${showKey ? 'on' : ''}" data-act="key"><i data-lucide="key-round"></i> ${showKey ? 'Hide key' : 'Show key (only you)'}</button>
              <button class="btn" data-act="reset"><i data-lucide="rotate-ccw"></i> Reset</button>
              <button class="btn" data-act="pdf" ${busy ? 'disabled' : ''}><i data-lucide="file-down"></i> ${busy ? 'Preparing PDF…' : 'Download PDF'}</button>
            </div>
            ${inviteLink ? `<div class="invite"><i data-lucide="link"></i><input readonly value="${esc(inviteLink)}" aria-label="Invitation link"><button class="btn" data-act="copy"><i data-lucide="copy"></i> Copy</button></div>
              <p class="note">The link works once. Opening it in another browser after the student has joined will be rejected.</p>` : ''}
            <details class="howto"><summary><i data-lucide="braces"></i> How this exercise is built</summary>
              <p>The exercise is not hard-coded. It is a data record: an SVG image, fields positioned in % of the image, a word bank and the correct answer for each field. The same component renders it on screen, for the student and in the PDF. New exercises come in as content packages (JSON + SVG) with a preview before publishing, so the platform grows without code changes.</p>
              <pre>${esc(JSON.stringify({...s.lesson, fields: s.lesson.fields.map((f, i) => ({...f, answer: s.key ? s.words[s.key[i]] : '…'}))}, null, 2))}</pre>
              <p class="note">The answers above are visible only to the teacher. The student's browser receives the definition without them.</p>
            </details>
          ` : `<p class="note">${s.checked ? 'Your teacher has checked the answers.' : 'Your teacher sees your answers live.'}</p>`}
        </main>
      </div>`
    icons()
  }

  // --- teacher actions ---
  // Resolves once no move of this page is on its way to the server.
  const settled = () => new Promise(ok => { const wait = () => pending ? setTimeout(wait, 50) : ok(); wait() })
  async function act(name) {
    try {
      if (name === 'key') { showKey = !showKey; return render() }
      await settled() // check, reset and PDF must see the last move, not race it
      if (name === 'invite') {
        const {invite} = await api('invite', {id, auth})
        inviteLink = `${location.origin}/#join=${id}.${invite}`
        render(); copy(); return
      }
      if (name === 'copy') return copy()
      if (name === 'pdf') {
        busy = true; render()
        try {
          const blob = await api('pdf', {id, auth})
          const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: (s?.lesson?.id ?? 'lesson') + '.pdf'})
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
        } finally { busy = false; render() }
        return
      }
      apply(await api(name, {id, auth}))
    } catch (err) { onError(err) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(inviteLink); toast('Invitation link copied') }
    catch { const i = app.querySelector('.invite input'); i?.select(); toast('Select the link and copy it') }
  }

  // --- interactions: click/tap to select, drag with pointer (mouse, pen, touch) ---
  let drag = null, suppressClick = false
  app.onclick = e => {
    if (suppressClick) { suppressClick = false; return }
    const t = e.target
    const actBtn = t.closest('[data-act]'); if (actBtn) return act(actBtn.dataset.act)
    const clear = t.closest('[data-clear]'); if (clear) return move(Number(clear.dataset.clear), null)
    const chip = t.closest('.chip')
    if (chip) { const w = Number(chip.dataset.word); selected = selected === w ? null : w; return render() }
    const slot = t.closest('button.slot')
    if (slot) {
      const i = Number(slot.dataset.slot)
      if (selected !== null) return move(i, selected)
      if (s.answers[i] !== null) { selected = s.answers[i]; return render() }
    }
  }
  app.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest('[data-clear]')) return
    const src = e.target.closest('.chip, button.slot.filled')
    if (!src) return
    const value = src.classList.contains('chip') ? Number(src.dataset.word) : s.answers[Number(src.dataset.slot)]
    drag = {value, x: e.clientX, y: e.clientY, ghost: null, from: src.dataset.slot}
  }
  window.onpointermove = e => {
    if (!drag) return
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return
      drag.ghost = Object.assign(document.createElement('div'), {className: 'chip ghost', textContent: s.words[drag.value]})
      document.body.append(drag.ghost)
    }
    drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'
    app.querySelectorAll('.over').forEach(el => el.classList.remove('over'))
    document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot, [data-bank]')?.classList.add('over')
  }
  window.onpointerup = e => {
    if (!drag) return
    const d = drag; drag = null
    if (!d.ghost) return
    d.ghost.remove(); suppressClick = true; setTimeout(() => { suppressClick = false }, 0)
    const target = document.elementFromPoint(e.clientX, e.clientY)
    app.querySelectorAll('.over').forEach(el => el.classList.remove('over'))
    const slot = target?.closest('.slot')
    if (slot) return move(Number(slot.dataset.slot), d.value)
    if (target?.closest('[data-bank]') && d.from !== undefined) return move(Number(d.from), null)
  }
  window.onpointercancel = () => { drag?.ghost?.remove(); drag = null }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
  window.addEventListener('online', refresh)
  app.innerHTML = '<div class="center"><p>Loading lesson…</p></div>'
  refresh()
  connect(id, role, {
    refresh,
    changed: v => { if (!s || v > s.version) refresh() },
    status: v => { if (conn !== v) { conn = v; render() } },
    presence: list => {
      const next = list && list.filter((r, i, a) => a.indexOf(r) === i).sort()
      if (JSON.stringify(next) !== JSON.stringify(others)) { others = next; render() }
    }
  })
}

// ---------- routing ----------
async function route() {
  if (window.printData) return renderPrint(window.printData)
  const hash = new URLSearchParams(location.hash.slice(1))
  if (hash.has('join')) {
    const [id, invite] = hash.get('join').split('.')
    history.replaceState(null, '', '/#s=' + id) // never keep the invite in the address bar
    try {
      const {auth} = await api('join', {id, invite})
      store.set('luma:s:' + id, auth)
      return lesson(id, auth, 'student')
    } catch (err) {
      // The same browser reopening its own link simply continues the lesson.
      if (store.get('luma:s:' + id)) return lesson(id, store.get('luma:s:' + id), 'student')
      return message('This invitation is no longer valid', err.message + '. Ask your teacher for a new link.')
    }
  }
  if (hash.has('s') && store.get('luma:s:' + hash.get('s'))) return lesson(hash.get('s'), store.get('luma:s:' + hash.get('s')), 'student')
  if (hash.has('t') && store.get('luma:t:' + hash.get('t'))) return lesson(hash.get('t'), store.get('luma:t:' + hash.get('t')), 'teacher')
  if (hash.has('s') || hash.has('t')) return message('Lesson not available here', 'This lesson belongs to another browser. Ask your teacher for a new invitation link.')
  landing()
}
window.addEventListener('hashchange', () => location.reload())
route()
