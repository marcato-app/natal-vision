// Natal Vision: Worker do Cloudflare que serve o site e a API em cima do D1.
// Tabelas (já criadas no natal-db): nv_events(code, owner, data, version, updated_at) e nv_secrets(code, pid, to_pid).
// Cada celular tem um token aleatório; o "uid" é um hash dele, então ninguém se passa por outro celular.

const HEADERS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-token',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS'
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: HEADERS })
const MAX = 400_000 // tamanho máximo de um evento (bytes)
const CODE = /^[A-Z0-9-]{4,32}$/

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
          return json({ version: row.version, data: JSON.parse(row.data) })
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
            return json({ conflict: true, version: cur.version, data: JSON.parse(cur.data) }, 409)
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

      // Cada pessoa só lê o próprio resultado
      if (sub === 'secret' && pid && req.method === 'GET') {
        const claims = JSON.parse(row.data).claims || {}
        if (pid !== uid && claims[pid] !== uid) return json({ error: 'forbidden' }, 403)
        const s = await DB.prepare('SELECT to_pid FROM nv_secrets WHERE code = ? AND pid = ?').bind(code, pid).first()
        return json({ to: s ? s.to_pid : null })
      }

      return json({ error: 'not_found' }, 404)
    } catch (e) {
      return json({ error: 'server', detail: String(e) }, 500)
    }
  }
}
