// Natal Vision: Worker do Cloudflare que serve o site e a API em cima do D1.
// Tabelas (já criadas no natal-db): nv_events(code, owner, data, version, updated_at) e nv_secrets(code, pid, to_pid).
// Cada celular tem um token aleatório; o "uid" é um hash dele, então ninguém se passa por outro celular.

const HEADERS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-token',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS'
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: HEADERS })
const MAX = 400_000 // tamanho máximo de um evento (bytes)
const CODE = /^[A-Z0-9-]{4,32}$/
const MAX_PHOTO = 1_400_000 // data URL (~1 MB de imagem)

async function sha(txt) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt))
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function uidOf(req) {
  const t = req.headers.get('x-token') || ''
  if (t.length < 20 || t.length > 200) return null
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('natal-vision:' + t))
  return [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function body(req) { try { return await req.json() } catch { return {} } }

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS })

    // Foto do mural (sem token, para funcionar em <img>)
    const ph = url.pathname.match(/^\/api\/ph\/([a-z0-9]{8,40})$/)
    if (ph && req.method === 'GET') {
      const r = await env.DB.prepare('SELECT mime, data FROM nv_photos WHERE id = ?').bind(ph[1]).first()
      if (!r) return new Response('not found', { status: 404 })
      const b64 = r.data.slice(r.data.indexOf(',') + 1)
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
      return new Response(bin, { headers: { 'content-type': r.mime, 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' } })
    }

    const uid = await uidOf(req)
    if (!uid) return json({ error: 'token' }, 401)
    const [, route, rawCode, sub, pid] = url.pathname.split('/').filter(Boolean)
    const DB = env.DB

    try {
      if (route === 'me') return json({ uid })
      if (route !== 'ev') return json({ error: 'not_found' }, 404)

      // Criar evento: quem cria vira dono (owner)
      if (!rawCode && req.method === 'POST') {
        const { data } = await body(req)
        const code = String(data?.code || '').toUpperCase()
        if (!CODE.test(code)) return json({ error: 'code' }, 400)
        data.code = code; data.owner = uid
        const txt = JSON.stringify(data)
        if (txt.length > MAX) return json({ error: 'too_big' }, 413)
        const r = await DB.prepare('INSERT OR IGNORE INTO nv_events (code, owner, data, version, updated_at) VALUES (?, ?, ?, 1, ?)')
          .bind(code, uid, txt, Date.now()).run()
        if (!r.meta.changes) return json({ error: 'exists' }, 409)
        return json({ version: 1, data })
      }

      const code = String(rawCode || '').toUpperCase()
      if (!CODE.test(code)) return json({ error: 'code' }, 400)
      const row = await DB.prepare('SELECT owner, data, version FROM nv_events WHERE code = ?').bind(code).first()
      if (!row) return json({ error: 'not_found' }, 404)

      if (!sub) {
        // Ler (com ?since=versão devolve só "same" se nada mudou)
        if (req.method === 'GET') {
          const since = Number(url.searchParams.get('since') || 0)
          if (since === row.version) return json({ same: true, version: row.version })
          const data = JSON.parse(row.data); data.owner = row.owner
          return json({ version: row.version, data })
        }
        // Salvar com controle de versão: se outra pessoa salvou antes, devolve 409 com o atual
        if (req.method === 'PUT') {
          const { data, version } = await body(req)
          if (!data || typeof version !== 'number') return json({ error: 'bad_request' }, 400)
          data.owner = row.owner; data.code = code
          const txt = JSON.stringify(data)
          if (txt.length > MAX) return json({ error: 'too_big' }, 413)
          const r = await DB.prepare('UPDATE nv_events SET data = ?, version = version + 1, updated_at = ? WHERE code = ? AND version = ?')
            .bind(txt, Date.now(), code, version).run()
          if (!r.meta.changes) {
            const cur = await DB.prepare('SELECT data, version FROM nv_events WHERE code = ?').bind(code).first()
            const cd = JSON.parse(cur.data); cd.owner = row.owner
            return json({ conflict: true, version: cur.version, data: cd }, 409)
          }
          return json({ version: version + 1 })
        }
      }

      // Amigo secreto: só quem organiza grava o sorteio
      if (sub === 'secrets' && req.method === 'POST') {
        if (row.owner !== uid) return json({ error: 'forbidden' }, 403)
        const { map } = await body(req)
        const entries = Object.entries(map || {}).slice(0, 200)
        await DB.batch([
          DB.prepare('DELETE FROM nv_secrets WHERE code = ?').bind(code),
          ...entries.map(([p, to]) => DB.prepare('INSERT INTO nv_secrets (code, pid, to_pid) VALUES (?, ?, ?)').bind(code, String(p), String(to)))
        ])
        return json({ ok: true })
      }

      // Mural de fotos
      if (sub === 'photos') {
        if (req.method === 'GET' && !pid) {
          const { results } = await DB.prepare('SELECT id, by_pid, caption, created_at FROM nv_photos WHERE code = ? ORDER BY created_at DESC LIMIT 300').bind(code).all()
          return json({ photos: results })
        }
        if (req.method === 'POST' && !pid) {
          const { data, caption, by } = await body(req)
          const m = /^data:(image\/(jpeg|png|webp));base64,/.exec(data || '')
          if (!m) return json({ error: 'image' }, 400)
          if (data.length > MAX_PHOTO) return json({ error: 'too_big' }, 413)
          const n = await DB.prepare('SELECT COUNT(*) AS n FROM nv_photos WHERE code = ? AND by_uid = ?').bind(code, uid).first()
          if (n.n >= 60) return json({ error: 'limit' }, 429)
          const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
          await DB.prepare('INSERT INTO nv_photos (id, code, by_pid, by_uid, caption, created_at, mime, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(id, code, String(by || '').slice(0, 40), uid, String(caption || '').slice(0, 140), Date.now(), m[1], data).run()
          return json({ id })
        }
        if (req.method === 'DELETE' && pid) {
          const r = await DB.prepare('SELECT by_uid FROM nv_photos WHERE id = ? AND code = ?').bind(pid, code).first()
          if (!r) return json({ ok: true })
          if (r.by_uid !== uid && row.owner !== uid) return json({ error: 'forbidden' }, 403)
          await DB.prepare('DELETE FROM nv_photos WHERE id = ?').bind(pid).run()
          return json({ ok: true })
        }
      }

      // PIN do administrador: quem organiza define; com o PIN, outro aparelho vira administrador
      if (sub === 'admin' && req.method === 'POST') {
        const { pin, action } = await body(req)
        if (!/^[0-9]{4,8}$/.test(String(pin || ''))) return json({ error: 'pin' }, 400)
        const hash = await sha('nv-admin:' + code + ':' + pin)
        if (action === 'set') {
          if (row.owner !== uid) return json({ error: 'forbidden' }, 403)
          await DB.prepare('INSERT INTO nv_admin (code, pin_hash) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET pin_hash = excluded.pin_hash').bind(code, hash).run()
          return json({ ok: true })
        }
        if (action === 'claim') {
          const a = await DB.prepare('SELECT pin_hash FROM nv_admin WHERE code = ?').bind(code).first()
          if (!a || a.pin_hash !== hash) return json({ error: 'wrong_pin' }, 403)
          await DB.prepare('UPDATE nv_events SET owner = ?, version = version + 1 WHERE code = ?').bind(uid, code).run()
          return json({ ok: true })
        }
      }

      // Cada pessoa só lê o próprio resultado
      if (sub === 'secret' && pid && req.method === 'GET') {
        const claims = JSON.parse(row.data).claims || {}
        if (pid !== uid && claims[pid] !== uid) return json({ error: 'forbidden' }, 403)
        const s = await DB.prepare('SELECT to_pid FROM nv_secrets WHERE code = ? AND pid = ?').bind(code, pid).first()
        return json({ to: s ? s.to_pid : null })
      }

      // Prêmios do Ano: votação secreta (votos ficam fora do JSON público)
      if (sub === 'votes') {
        await DB.prepare('CREATE TABLE IF NOT EXISTS nv_votes (code TEXT, cat TEXT, voter TEXT, target TEXT, updated_at INTEGER, PRIMARY KEY (code, cat, voter))').run()
        const data = JSON.parse(row.data)
        const claims = data.claims || {}
        const people = data.people || []
        const asked = url.searchParams.get('pid')
        // quem vota: o nome ligado a este aparelho; senão o nome escolhido no app (navegador do WhatsApp etc.)
        let myPid = Object.keys(claims).find(k => claims[k] === uid) || null
        if (!myPid && asked && people.some(p => p.id === asked)) myPid = asked
        const aw = data.awards || {}
        const isOwner = row.owner === uid
        // votar / trocar voto
        if (req.method === 'PUT') {
          if (!myPid) return json({ error: 'claim' }, 403)
          if (!aw.open) return json({ error: 'closed' }, 403)
          const { cat, target } = await body(req)
          if (!cat || !target || !people.some(p => p.id === target)) return json({ error: 'bad' }, 400)
          // "Melhor look da noite" só abre no dia 24/12 (horário de Brasília)
          if (['look','repeteco','risada','emocionado','selfie','competitivo'].includes(cat) && Date.now() < Date.parse('2026-12-24T00:00:00-03:00')) return json({ error: 'locked' }, 403)
          await DB.prepare('INSERT INTO nv_votes (code, cat, voter, target, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(code, cat, voter) DO UPDATE SET target = excluded.target, updated_at = excluded.updated_at')
            .bind(code, String(cat), myPid, String(target), Date.now()).run()
          return json({ ok: true })
        }
        if (req.method === 'GET') {
          const rs = await DB.prepare('SELECT cat, voter, target FROM nv_votes WHERE code = ?').bind(code).all()
          const all = rs.results || []
          const mine = {}
          for (const v of all) if (v.voter === myPid) mine[v.cat] = v.target
          const voters = new Set(all.map(v => v.voter)).size
          // resultados: só das categorias já reveladas (dono vê tudo com ?all=1)
          const shown = new Set(aw.shown || [])
          const seeAll = isOwner && url.searchParams.get('all') === '1'
          const results = {}
          for (const v of all) {
            if (!seeAll && !shown.has(v.cat)) continue
            results[v.cat] = results[v.cat] || {}
            results[v.cat][v.target] = (results[v.cat][v.target] || 0) + 1
          }
          return json({ me: myPid, mine, voters, results })
        }
      }

      return json({ error: 'not_found' }, 404)
    } catch (e) {
      return json({ error: 'server', detail: String(e) }, 500)
    }
  }
}
