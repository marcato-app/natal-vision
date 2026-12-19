// Camada de dados. Com as chaves do Firebase no .env usa Firestore em tempo real;
// sem chaves roda em "modo demonstração", salvando só neste aparelho.
import { initializeApp } from 'firebase/app'
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth'
import {
  getFirestore, doc, getDoc, setDoc, onSnapshot, runTransaction, writeBatch, collection
} from 'firebase/firestore'

const env = import.meta.env
const cfg = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID
}
export const CF = env.VITE_BACKEND === 'cf'
export const DEMO = !CF && (!cfg.apiKey || !cfg.projectId)

const clone = o => JSON.parse(JSON.stringify(o))
const rid = () => Math.random().toString(36).slice(2, 10)

/* ---------------- Modo demonstração (localStorage) ---------------- */
function localBackend() {
  const subs = {}
  const read = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sem storage */ } }
  const mem = {}
  const get = code => mem[code] || (mem[code] = read('nv-ev-' + code))
  const emit = code => (subs[code] || []).forEach(cb => cb(clone(get(code))))
  return {
    demo: true,
    async uid() {
      let id = read('nv-uid'); if (!id) { id = 'u' + rid(); write('nv-uid', id) } return id
    },
    async exists(code) { return !!get(code) },
    async create(ev) { mem[ev.code] = clone(ev); write('nv-ev-' + ev.code, ev); emit(ev.code) },
    subscribe(code, cb) {
      (subs[code] ||= []).push(cb); setTimeout(() => cb(clone(get(code))), 0)
      return () => { subs[code] = subs[code].filter(f => f !== cb) }
    },
    async mutate(code, fn) {
      const d = clone(get(code)); if (!d) return; fn(d)
      mem[code] = d; write('nv-ev-' + code, d); emit(code)
    },
    async setSecrets(code, map) { write('nv-sec-' + code, map) },
    _photos: [],
    photoUrl(id) { return (this._photos.find(p => p.id === id) || {}).data || '' },
    async listPhotos() { return this._photos.map(({ data, ...p }) => p) },
    async uploadPhoto(code, data, caption, by) { const id = 'f' + rid(); this._photos.unshift({ id, by_pid: by, caption, created_at: Date.now(), data }); return id },
    async deletePhoto(code, id) { this._photos = this._photos.filter(p => p.id !== id) },
    async adminPin() { /* demonstração: todo mundo é administrador */ },
    async votes(code, all) {
      const v = read('nv-votes-' + code) || {}, d = read('nv-ev-' + code) || {}, aw = d.awards || {}
      const me = Object.keys(d.claims || {})[0] || null, mine = v[me] || {}
      const results = {}
      for (const voter in v) for (const cat in v[voter]) {
        if (!all && !(aw.shown || []).includes(cat)) continue
        results[cat] = results[cat] || {}; const t = v[voter][cat]; results[cat][t] = (results[cat][t] || 0) + 1
      }
      return { me, mine, voters: Object.keys(v).length, results }
    },
    async vote(code, cat, target) {
      const v = read('nv-votes-' + code) || {}, d = read('nv-ev-' + code) || {}
      const me = Object.keys(d.claims || {})[0] || 'demo'
      v[me] = { ...(v[me] || {}), [cat]: target }; write('nv-votes-' + code, v)
    },
    watchSecret(code, pid, cb) {
      const f = () => cb((read('nv-sec-' + code) || {})[pid] || null); f()
      const un = this.subscribe(code, f); return un
    }
  }
}

/* ---------------- Firebase (tempo real) ---------------- */
function firebaseBackend() {
  const app = initializeApp(cfg)
  const auth = getAuth(app)
  const db = getFirestore(app)
  let ready = null
  const ensure = () => ready ||= new Promise((res, rej) => {
    const un = onAuthStateChanged(auth, u => {
      if (u) { un(); res(u.uid) } else signInAnonymously(auth).catch(rej)
    })
  })
  const ref = code => doc(db, 'events', code)
  return {
    demo: false,
    uid: ensure,
    async exists(code) { await ensure(); return (await getDoc(ref(code))).exists() },
    async create(ev) { await ensure(); await setDoc(ref(ev.code), ev) },
    subscribe(code, cb) {
      let un = () => {}
      ensure().then(() => { un = onSnapshot(ref(code), s => cb(s.exists() ? s.data() : null)) })
      return () => un()
    },
    // Transação: dois lances ao mesmo tempo nunca se perdem
    async mutate(code, fn) {
      await ensure()
      await runTransaction(db, async tx => {
        const s = await tx.get(ref(code)); if (!s.exists()) return
        const d = s.data(); fn(d); tx.set(ref(code), d)
      })
    },
    // Cada resultado do amigo secreto fica num documento que só o dono consegue ler
    async setSecrets(code, map) {
      await ensure()
      const b = writeBatch(db)
      Object.entries(map).forEach(([pid, to]) => b.set(doc(collection(db, 'events', code, 'secret'), pid), { to }))
      await b.commit()
    },
    watchSecret(code, pid, cb) {
      let un = () => {}
      ensure().then(() => {
        un = onSnapshot(doc(db, 'events', code, 'secret', pid), s => cb(s.exists() ? s.data().to : null), () => cb(null))
      })
      return () => un()
    }
  }
}


/* ---------------- Cloudflare Worker + D1 ---------------- */
function cloudflareBackend() {
  const API = (env.VITE_API_URL || '') + '/api'
  const token = () => {
    let t = null
    try { t = localStorage.getItem('nv-token') } catch { /* sem storage */ }
    if (!t) {
      t = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('')
      try { localStorage.setItem('nv-token', t) } catch { /* sem storage */ }
    }
    return t
  }
  const call = async (path, opt = {}) => {
    const r = await fetch(API + path, { ...opt, headers: { 'content-type': 'application/json', 'x-token': token() } })
    let b = {}; try { b = await r.json() } catch { /* vazio */ }
    return { status: r.status, body: b }
  }
  const cache = {}, subs = {}, timers = {}
  const emit = code => (subs[code] || []).forEach(cb => cb(cache[code] ? clone(cache[code].data) : null))
  async function pull(code) {
    const c = cache[code]
    const r = await call(`/ev/${code}${c ? `?since=${c.version}` : ''}`)
    if (r.status === 404) { if (cache[code] !== null) { cache[code] = null; emit(code) } return }
    if (r.status !== 200 || r.body.same) return
    cache[code] = { version: r.body.version, data: r.body.data }; emit(code)
  }
  // Atualiza mais rápido durante o leilão e o bingo; pausa quando o app está em segundo plano
  const every = code => {
    const d = cache[code]?.data
    if (typeof document !== 'undefined' && document.hidden) return 20000
    if (d?.auc?.live || (d?.bingo?.drawn?.length && !d.bingo.winner)) return 1500
    return 4000
  }
  function loop(code) {
    clearTimeout(timers[code])
    timers[code] = setTimeout(async () => { try { await pull(code) } catch { /* offline */ } if (subs[code]?.length) loop(code) }, every(code))
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
    if (!document.hidden) Object.keys(subs).forEach(c => { if (subs[c].length) { pull(c).catch(() => {}); loop(c) } })
  })
  let myUid = null
  return {
    demo: false,
    async uid() { if (!myUid) { const r = await call('/me'); if (r.status !== 200) throw new Error('uid'); myUid = r.body.uid } return myUid },
    async exists(code) {
      const r = await call(`/ev/${code}`)
      if (r.status === 200) { cache[code] = { version: r.body.version, data: r.body.data }; return true }
      if (r.status === 404) return false
      throw new Error('exists ' + r.status)
    },
    async create(ev) {
      const r = await call('/ev', { method: 'POST', body: JSON.stringify({ data: ev }) })
      if (r.status === 200) { cache[ev.code] = { version: r.body.version, data: r.body.data }; emit(ev.code); return }
      if (r.status === 409) return // alguém criou ao mesmo tempo: segue com o que existe
      throw new Error('create ' + r.status)
    },
    subscribe(code, cb) {
      (subs[code] ||= []).push(cb)
      if (cache[code] !== undefined) setTimeout(() => cb(cache[code] ? clone(cache[code].data) : null), 0)
      pull(code).catch(() => {}).finally(() => loop(code))
      return () => { subs[code] = subs[code].filter(f => f !== cb); if (!subs[code].length) clearTimeout(timers[code]) }
    },
    async mutate(code, fn) {
      for (let i = 0; i < 6; i++) {
        if (!cache[code]) await pull(code)
        const c = cache[code]; if (!c) return
        const d = clone(c.data); fn(d)
        const r = await call(`/ev/${code}`, { method: 'PUT', body: JSON.stringify({ data: d, version: c.version }) })
        if (r.status === 200) { cache[code] = { version: r.body.version, data: d }; emit(code); return }
        if (r.status === 409) { cache[code] = { version: r.body.version, data: r.body.data }; continue }
        throw new Error('save ' + r.status)
      }
      throw new Error('conflict')
    },
    async setSecrets(code, map) {
      const r = await call(`/ev/${code}/secrets`, { method: 'POST', body: JSON.stringify({ map }) })
      if (r.status !== 200) throw new Error('secrets ' + r.status)
    },
    photoUrl: id => API + '/ph/' + id,
    async listPhotos(code) { const r = await call(`/ev/${code}/photos`); return r.status === 200 ? r.body.photos : [] },
    async uploadPhoto(code, data, caption, by) {
      const r = await call(`/ev/${code}/photos`, { method: 'POST', body: JSON.stringify({ data, caption, by }) })
      if (r.status !== 200) throw new Error(r.body.error || 'upload ' + r.status)
      return r.body.id
    },
    async deletePhoto(code, id) { await call(`/ev/${code}/photos/${id}`, { method: 'DELETE' }) },
    async votes(code, all, pid) {
      const q = new URLSearchParams(); if (all) q.set('all', '1'); if (pid) q.set('pid', pid)
      const r = await call(`/ev/${code}/votes?${q}`)
      if (r.status !== 200) throw new Error(r.body.error || 'votes')
      return r.body
    },
    async vote(code, cat, target, pid) {
      const r = await call(`/ev/${code}/votes${pid ? '?pid=' + encodeURIComponent(pid) : ''}`, { method: 'PUT', body: JSON.stringify({ cat, target }) })
      if (r.status !== 200) throw new Error(r.body.error || 'vote')
    },
    async adminPin(code, pin, action) {
      const r = await call(`/ev/${code}/admin`, { method: 'POST', body: JSON.stringify({ pin, action }) })
      if (r.status !== 200) throw new Error(r.body.error || 'admin')
      if (action === 'claim') { delete cache[code]; await pull(code) }
    },
    watchSecret(code, pid, cb) {
      let lastDrawn = null
      const fetchIt = () => call(`/ev/${code}/secret/${pid}`).then(r => cb(r.status === 200 ? r.body.to : null)).catch(() => cb(null))
      return this.subscribe(code, d => {
        const drawn = !!d?.secret?.drawn
        if (drawn !== lastDrawn) { lastDrawn = drawn; if (drawn) fetchIt(); else cb(null) }
      })
    }
  }
}

export const backend = CF ? cloudflareBackend() : DEMO ? localBackend() : firebaseBackend()
export { rid }
