import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { backend, DEMO } from './backend'
import { newEvent, demoEvent, newCode, fmt, COLORS, schedKey } from './lib'
import { NATIVE, ADSENSE, loadAdsense, showBanner, showInterstitial, scheduleCountdown, notifyNow, askPermission } from './native'
import { Icon } from './icons'
import * as Screens from './screens'
import ModoTV from './tv'
import { HOME, HOME_CODE, homeEvent, ALBUM_2025, foto, RV, FESTA } from './casa'

export const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)
export const EmbedCtx = createContext(false)

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sem storage */ } }
}
export const DEFAULT_NOTIF = { countdown: true, secret: true, dishes: true, pay: true, auction: true, bingo: true }

/* ---------- navegação ---------- */
export const TABS = [
  ['hub', 'Início', 'home'], ['ceia', 'Ceia', 'dish'], ['amigo', 'Amigo', 'gift'], ['diversao', 'Diversão', 'game'], ['fotos', 'Fotos', 'photo']
].filter(t => !(RV && t[0] === 'amigo'))
const CEIA = ['presenca', 'pratos', 'programa', 'vaquinha']
const PARENT = { leilao: 'diversao', bingo: 'diversao', jogos: 'diversao', ranking: 'diversao', premios: 'diversao', avisos: 'hub', admin: 'hub' }
const tabOf = v => (CEIA.includes(v) ? 'ceia' : PARENT[v] || v)

/* ---------- peças compartilhadas ---------- */
export function Avatar({ id, size = 36 }) {
  const { E } = useApp()
  const i = Math.max(0, E.people.findIndex(p => p.id === id))
  const p = E.people[i]
  return <span className="av" style={{ background: COLORS[i % COLORS.length], width: size, height: size, fontSize: size * 0.4 }}>{(p?.name || '?').trim()[0]?.toUpperCase()}</span>
}
export const nameOf = (E, id) => E.people.find(p => p.id === id)?.name || '—'
export const adminName = E => {
  const pid = Object.entries(E.claims || {}).find(([, u]) => u === E.owner)?.[0]
  return pid ? nameOf(E, pid) : 'quem organiza'
}

export function Header({ title, sub }) {
  const { go, view, me, openWho } = useApp()
  const embedded = useContext(EmbedCtx)
  if (embedded) return null
  const parent = PARENT[view]
  return (
    <header className="bar">
      {parent ? <button className="icon-btn" onClick={() => go(parent)} aria-label="Voltar"><Icon n="back" /></button> : <span className="bar-gap" />}
      <div className="bar-t"><h1>{title}</h1>{sub && <small>{sub}</small>}</div>
      <button className="me-btn" onClick={openWho} aria-label="Sua conta">{me?.name?.trim()[0]?.toUpperCase() || '?'}</button>
    </header>
  )
}

export function AdBar() {
  const ref = useRef(null)
  useEffect(() => {
    if (HOME || NATIVE || !ADSENSE || !ref.current) return
    loadAdsense()
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}) } catch { /* bloqueador */ }
  }, [])
  if (HOME || NATIVE) return null
  return (
    <div className="ad" ref={ref}>
      {ADSENSE
        ? <ins className="adsbygoogle" style={{ display: 'block', width: '100%', height: 54 }} data-ad-client={ADSENSE.client} data-ad-slot={ADSENSE.slot} data-ad-format="horizontal" data-full-width-responsive="false" />
        : <span><b>AD</b> Espaço do anúncio</span>}
    </div>
  )
}

function TabBar() {
  const { view, go } = useApp()
  const cur = tabOf(view)
  return (
    <nav className={'tabbar' + (HOME || NATIVE ? '' : ' with-ad')} aria-label="Navegação">
      {TABS.map(([v, l, ic]) => (
        <button key={v} className={cur === v ? 'on' : ''} onClick={() => go(v)} aria-current={cur === v ? 'page' : undefined}>
          <Icon n={ic} /><span>{l}</span>
        </button>
      ))}
    </nav>
  )
}

export function useCountdown(date) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t) }, [])
  const p = Math.max(0, new Date(date) - new Date())
  return [Math.floor(p / 864e5), Math.floor(p / 36e5) % 24, Math.floor(p / 6e4) % 60, Math.floor(p / 1e3) % 60]
}
function Countdown({ date }) {
  const c = useCountdown(date)
  return (
    <div className="count" role="timer">
      {['dias', 'horas', 'min', 'seg'].map((l, i) => <div key={l}><b>{String(c[i]).padStart(2, '0')}</b><span>{l}</span></div>)}
    </div>
  )
}
const dateLabel = d => new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/* ---------- Entrada (app geral) ---------- */
function Entry({ onEnter }) {
  const [mode, setMode] = useState('join')
  const [f, setF] = useState({ code: '', name: '', evName: 'Natal da Família', date: '2026-12-24T20:00', place: '' })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const run = fn => async () => { setErr(''); setBusy(true); try { await fn() } catch (e) { console.error(e); setErr('Não deu certo. Confira a internet e tente de novo.') } setBusy(false) }
  const join = run(async () => {
    const code = f.code.trim().toUpperCase(); const name = f.name.trim()
    if (!code || !name) return setErr('Preencha o código e seu nome.')
    if (!(await backend.exists(code))) return setErr('Não achei esse código. Confira com quem organizou.')
    const uid = await backend.uid()
    await backend.mutate(code, d => {
      if (!d.people.some(p => p.id === uid)) d.people.push({ id: uid, name, rsvp: 'sim', guests: 0, diet: [], group: 'Adultos' })
      d.claims = { ...(d.claims || {}), [uid]: uid }
    })
    onEnter(code, uid)
  })
  const create = run(async () => {
    const name = f.name.trim(); if (!name) return setErr('Coloque seu nome.')
    const uid = await backend.uid(); let code = newCode()
    while (await backend.exists(code)) code = newCode()
    await backend.create(newEvent({ code, name: f.evName.trim() || 'Natal da Família', date: f.date, place: f.place.trim() || 'A definir', owner: uid, ownerName: name }))
    onEnter(code, uid, true)
  })
  const demo = run(async () => {
    const uid = await backend.uid(); const ev = demoEvent(uid, f.name.trim() || 'Você')
    await backend.create(ev); onEnter(ev.code, uid)
  })
  return (
    <div className="app">
      <section className="hero plain">
        <div className="hero-in">
          <span className="brand-ic"><Icon n="gift" /></span>
          <h2 className="display">Natal <em>Vision</em></h2>
          <p>Amigo secreto, ceia, vaquinha, leilão e bingo da família em um só lugar.</p>
        </div>
      </section>
      <main className="main">
        <div className="seg2">
          <button className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>Entrar com código</button>
          <button className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>Organizar um Natal</button>
        </div>
        <div className="card">
          {mode === 'join' ? <>
            <label htmlFor="c">Código do evento</label>
            <input id="c" value={f.code} onChange={set('code')} placeholder="Ex.: NV7K2P" autoCapitalize="characters" autoComplete="off" />
          </> : <>
            <label htmlFor="en">Nome do evento</label><input id="en" value={f.evName} onChange={set('evName')} />
            <label htmlFor="ed">Data e hora da ceia</label><input id="ed" type="datetime-local" value={f.date} onChange={set('date')} />
            <label htmlFor="ep">Local</label><input id="ep" value={f.place} onChange={set('place')} placeholder="Ex.: Casa da Vó" />
          </>}
          <label htmlFor="n">Seu nome</label>
          <input id="n" value={f.name} onChange={set('name')} placeholder="Como a família te chama" />
          {err && <p className="err">{err}</p>}
          <button className="btn w mt" disabled={busy} onClick={mode === 'join' ? join : create}>
            {busy ? 'Aguarde…' : mode === 'join' ? 'Entrar' : 'Criar evento'}
          </button>
        </div>
        <button className="btn ghost w" disabled={busy} onClick={demo}>Ver demonstração com família de exemplo</button>
        {DEMO && <p className="fine">Modo demonstração: os dados ficam só neste aparelho.</p>}
      </main>
    </div>
  )
}

/* ---------- Modo casa: escolher o próprio nome ---------- */
function HomePicker({ onEnter }) {
  const [E, setE] = useState(undefined)
  const [uid, setUid] = useState(null)
  const [err, setErr] = useState('')
  const [ask, setAsk] = useState(null)
  const [novo, setNovo] = useState('')
  useEffect(() => {
    let un = () => {}, alive = true
    ;(async () => {
      try {
        const u = await backend.uid(); if (!alive) return; setUid(u)
        if (!(await backend.exists(HOME_CODE))) await backend.create(homeEvent(u))
        if (alive) un = backend.subscribe(HOME_CODE, setE)
      } catch (e) { console.error(e); setErr('Não consegui conectar. Confira a internet e abra o link de novo.') }
    })()
    return () => { alive = false; un() }
  }, [])
  const claim = async id => {
    await backend.mutate(HOME_CODE, d => { d.claims = { ...(d.claims || {}), [id]: uid } })
    onEnter(HOME_CODE, id)
  }
  const pick = p => { const c = E.claims?.[p.id]; if (c && c !== uid) setAsk(p); else claim(p.id) }
  const add = async () => {
    const n = novo.trim(); if (!n) return
    const id = 'p' + Math.random().toString(36).slice(2, 8)
    await backend.mutate(HOME_CODE, d => {
      d.people.push({ id, name: n, rsvp: 'sim', guests: 0, diet: [], group: 'Adultos' })
      d.claims = { ...(d.claims || {}), [id]: uid }
    })
    onEnter(HOME_CODE, id)
  }
  return (
    <div className="app">
      <section className="hero" style={RV ? undefined : { backgroundImage: `url(${foto('hero')})` }}>
        <div className="hero-shade" />
        <div className="hero-in bottom">
          <span className="pill-glass">{RV ? 'Réveillon 2027' : 'Natal 2026'}</span>
          <h2 className="display">{(E?.name || 'Natal em Família').replace(/ Família$/, '')} <em>Família</em></h2>
          {E && <p>{dateLabel(E.date)} · {E.place}</p>}
        </div>
      </section>
      <main className="main lift">
        {err && <div className="card warn"><b>{err}</b></div>}
        {!E && !err && <div className="center pad"><div className="spinner" /></div>}
        {E && <>
          <div className="card">
            <h3 className="card-t">Quem é você?</h3>
            <p className="mute m0">Toque no seu nome. Só precisa fazer isso uma vez neste celular.</p>
            <div className="names">
              {E.people.map((p, i) => {
                const other = E.claims?.[p.id] && E.claims[p.id] !== uid
                return <button key={p.id} className="name" onClick={() => pick(p)}>
                  <span className="av" style={{ background: COLORS[i % COLORS.length], width: 38, height: 38 }}>{p.name.trim()[0]?.toUpperCase()}</span>
                  <span className="grow left"><b>{p.name}</b>{other && <small className="mute block">Já entrou</small>}</span>
                </button>
              })}
            </div>
          </div>
          <div className="card">
            <h3 className="card-t">Não está na lista?</h3>
            <div className="row"><input value={novo} onChange={e => setNovo(e.target.value)} placeholder="Seu nome" aria-label="Seu nome" />
              <button className="btn" onClick={add}>Entrar</button></div>
          </div>
        </>}
      </main>
      {ask && <div className="modal" onClick={e => e.target === e.currentTarget && setAsk(null)}>
        <div className="sheet" role="dialog" aria-modal="true">
          <h3>Você é {ask.name}?</h3>
          <p className="mute">Esse nome já foi escolhido em outro celular. Se for você mesmo (trocou de celular, por exemplo), pode continuar.</p>
          <div className="row mt"><button className="btn ghost grow" onClick={() => setAsk(null)}>Não sou</button>
            <button className="btn grow" onClick={() => { const id = ask.id; setAsk(null); claim(id) }}>Sou eu</button></div>
        </div></div>}
    </div>
  )
}

/* ---------- Início ---------- */
function Row({ icon, color, title, text, onClick, done }) {
  return (
    <button className="row-item" onClick={onClick}>
      <span className="ic" style={{ background: color }}><Icon n={icon} /></span>
      <span className="grow left"><b>{title}</b><span className={'block sm ' + (done ? 'ok-text' : 'mute')}>{text}</span></span>
      <span className="chev"><Icon n="chev" /></span>
    </button>
  )
}

function Hub() {
  const { E, go, meId, me, isOwner } = useApp()
  const c = useCountdown(E.date)
  const myVotes = (E.menu || []).filter(m => (m.votes || []).includes(meId)).length
  const owes = E.pay.value > 0 && !E.pay.paid[meId]
  const sched = [...E.sched].sort((a, b) => schedKey(a.t).localeCompare(schedKey(b.t))).slice(0, 4)
  const yes = E.people.filter(p => p.rsvp === 'sim').reduce((s, p) => s + 1 + (+p.guests || 0), 0)
  const [first, ...rest] = (E.name || 'Natal em Família').split(' ')
  return <>
    <section className="hero tall" style={E.home && !RV ? { backgroundImage: `url(${foto('hero')})` } : undefined}>
      {E.home && !RV ? <div className="hero-shade" /> : null}
      <div className="hero-top">
        <span className="pill-glass">{E.place}</span>
        <HeroMe />
      </div>
      <div className="hero-in bottom">
        <h2 className="display">{rest.length ? <>{first} {rest.slice(0, -1).join(' ')} <em>{rest.at(-1)}</em></> : <em>{first}</em>}</h2>
        <p>{dateLabel(E.date)}</p>
        <div className="count glass" role="timer">
          {['dias', 'horas', 'min', 'seg'].map((l, i) => <div key={l}><b>{String(c[i]).padStart(2, '0')}</b><span>{l}</span></div>)}
        </div>
      </div>
    </section>
    <main className="main lift">
      {E.auc.live && <button className="card live w left" onClick={() => go('leilao')}><b>O leilão está ao vivo!</b><span className="block">Toque para dar seu lance</span></button>}
      {E.awards?.open && <button className="card live w left" onClick={() => go('premios')}><b>Prêmios do Ano 2026</b><span className="block">Votação secreta aberta: toque para votar</span></button>}

      <h3 className="sec">Sua parte, {me?.name}</h3>
      <div className="card list-card">
        <Row icon="users" color="#2f7d5b" title="Presença" onClick={() => go('presenca')}
          text={me?.rsvp === 'sim' ? `Confirmado${+me.guests ? ` com ${me.guests} acompanhante(s)` : ''}` : me?.rsvp === 'nao' ? 'Você disse que não vai' : 'Confirme se você vai'} done={me?.rsvp === 'sim'} />
        <Row icon="dish" color="#0f3d2e" title={RV ? 'Cardápio da virada' : 'Cardápio da ceia'} onClick={() => go('pratos')}
          text={myVotes ? `Você votou em ${myVotes} ${myVotes === 1 ? 'opção' : 'opções'}` : 'Vote nos pratos que você quer'} done={myVotes > 0} />
        {E.pay.value > 0 && <Row icon="money" color="#1d6fa5" title="Vaquinha" onClick={() => go('vaquinha')}
          text={owes ? `Falta seu Pix de ${fmt(E.pay.value)}` : 'Pago, valeu!'} done={!owes} />}
        {!RV && <Row icon="gift" color="#b3122e" title="Amigo secreto" onClick={() => go('amigo')}
          text={E.secret.drawn ? (E.secret.seen[meId] ? 'Você já viu quem tirou' : 'Sorteio feito! Toque para ver') : `O sorteio será feito por ${adminName(E)} na hora certa`} done={!!E.secret.seen[meId]} />}
      </div>

      <div className="sec-row"><h3 className="sec">A noite</h3><button className="link" onClick={() => go('programa')}>Ver tudo</button></div>
      <div className="card timeline">
        {sched.map(x => <div key={x.id} className="tl"><span className="time">{x.t}</span><span className="dot" /><span>{x.title}</span></div>)}
      </div>

      {E.home && !RV && <>
        <div className="sec-row"><h3 className="sec">Natal 2025</h3><button className="link" onClick={() => go('fotos')}>Abrir mural</button></div>
        <div className="strip">
          {ALBUM_2025.map(a => <button key={a.f} className="strip-ph" onClick={() => go('fotos')} aria-label={a.c}><img src={foto(a.f, true)} alt={a.c} loading="lazy" /></button>)}
        </div>
      </>}

      <div className="stats">
        <div><b>{yes}</b><span>confirmados</span></div>
        <div><b>{new Set((E.menu || []).flatMap(m => m.votes || [])).size}</b><span>já votaram</span></div>
        <div><b>{E.auc.prizes.length}</b><span>prêmios no leilão</span></div>
      </div>

      {isOwner && <button className="card admin w left" onClick={() => go('admin')}>
        <span className="ic" style={{ background: 'var(--gold)' }}><Icon n="lock" /></span>
        <span className="grow"><b>Painel do administrador</b><span className="block sm mute">Sorteio, pessoas, data, local e PIN</span></span>
        <span className="chev"><Icon n="chev" /></span>
      </button>}
      <button className="link center w mt" onClick={() => go('avisos')}>Notificações</button>
      {DEMO && <p className="fine">Demonstração: toque na sua inicial lá em cima para fingir ser outra pessoa.</p>}
    </main>
  </>
}
function HeroMe() {
  const { me, openWho } = useApp()
  return <button className="me-btn glass" onClick={openWho} aria-label="Sua conta">{me?.name?.trim()[0]?.toUpperCase() || '?'}</button>
}

/* ---------- Tela da TV (endereço /#tv): só o mural, sem escolher nome ---------- */
function TVStandalone() {
  const [E, setE] = useState(undefined)
  const [list, setList] = useState([])
  const code = HOME ? HOME_CODE : store.get('nv-session', null)?.code
  useEffect(() => { if (!code) { setE(null); return } return backend.subscribe(code, setE) }, [code])
  useEffect(() => {
    if (!E) return
    const load = () => backend.listPhotos?.(E.code).then(setList).catch(() => {})
    load(); const t = setInterval(load, 60000); return () => clearInterval(t)
  }, [E?.photosRev, E?.code])
  if (E === undefined) return <div className="app center-screen"><div className="spinner" /></div>
  if (!E) return <div className="app center-screen"><p className="mute">Abra o site no celular primeiro e entre no evento.</p></div>
  const items = [...list.map(p => ({ key: p.id, src: backend.photoUrl(p.id), caption: p.by_pid ? 'Foto de ' + nameOf(E, p.by_pid) : '' })).reverse()]
  return <ModoTV items={items} title={E.name} date={E.date} sched={E.sched} playlist={E.playlist} onClose={() => { location.hash = ''; location.reload() }} />
}
const isTV = () => typeof location !== 'undefined' && (location.hash === '#tv' || location.pathname.replace(/\/$/, '').endsWith('/tv'))
export default function Root() { return isTV() ? <TVStandalone /> : <App /> }

/* ---------- App ---------- */
function App() {
  const [session, setSession] = useState(() => store.get('nv-session', null))
  const [E, setE] = useState(undefined)
  const [view, setView] = useState(() => (typeof location !== 'undefined' && location.hash === '#premios' ? 'premios' : 'hub'))
  const [ceiaTab, setCeiaTab] = useState('pratos')
  const [modal, setModal] = useState(null)
  const [t, setT] = useState(null)
  const [notif, setNotifState] = useState(() => store.get('nv-notif', DEFAULT_NOTIF))
  const prev = useRef(null); const tt = useRef(null)
  const [uid, setUid] = useState(null)
  useEffect(() => { backend.uid().then(setUid).catch(() => {}) }, [])

  const toast = useCallback((title, body) => { setT({ title, body }); clearTimeout(tt.current); tt.current = setTimeout(() => setT(null), 3200) }, [])
  const setNotif = n => { setNotifState(n); store.set('nv-notif', n) }

  useEffect(() => { if (NATIVE) showBanner() }, [])
  useEffect(() => {
    if (!session) { setE(undefined); return }
    return backend.subscribe(session.code, d => setE(d))
  }, [session?.code])

  // Avisos em tempo real quando algo muda
  useEffect(() => {
    const p = prev.current; prev.current = E
    if (!E || !p || p.code !== E.code) return
    const say = (k, a, b) => { toast(a, b); if (notif[k]) notifyNow(a, b) }
    if (!p.auc.live && E.auc.live) say('auction', 'O leilão começou!', E.auc.prizes.find(x => x.id === E.auc.live.pid)?.name || '')
    if (p.auc.live && !E.auc.live) {
      const w = E.auc.prizes.find(x => x.id === p.auc.live.pid)
      if (w?.win) say('auction', 'Dou-lhe três!', `${nameOf(E, w.win)} arrematou ${w.name} por ${fmt(w.price)}`)
      showInterstitial()
    }
    if (!p.secret.drawn && E.secret.drawn) { say('secret', 'Sorteio feito!', 'Abra o amigo secreto para ver quem você tirou'); showInterstitial() }
    if (!p.bingo.winner && E.bingo.winner) say('bingo', 'BINGO!', `${nameOf(E, E.bingo.winner)} ganhou a rodada`)
    if (E.bingo.drawn.length > p.bingo.drawn.length && view !== 'bingo') toast('Nova bola no bingo', 'Número ' + E.bingo.drawn.at(-1))
  }, [E])

  // Lembretes locais (contagem regressiva, Pix pendente, seu prato)
  const meIdS = session?.meId
  const myDishes = E ? E.dishes.filter(d => d.who === meIdS).map(d => d.name).join(', ') : ''
  const owes = E ? !E.pay.paid[meIdS] && E.pay.value > 0 : false
  useEffect(() => {
    if (!E) return
    const at = new Date(E.date).getTime(), extra = []
    if (notif.pay && owes) extra.push({ id: 120, title: 'Vaquinha do Natal', body: `Falta seu Pix de ${fmt(E.pay.value)}.`, schedule: { at: new Date(at - 2 * 864e5) } })
    if (notif.dishes && myDishes) extra.push({ id: 121, title: 'Não esquece!', body: `Você leva: ${myDishes}`, schedule: { at: new Date(at - 8 * 36e5) } })
    if (notif.countdown || extra.length) scheduleCountdown(notif.countdown ? E : { ...E, date: '1970-01-01' }, extra)
  }, [E?.date, E?.place, notif.countdown, notif.pay, notif.dishes, owes, myDishes])

  // Fecha o lote do leilão quando o tempo acaba
  useEffect(() => {
    if (!E?.auc.live) return
    const timer = setInterval(() => {
      const L = E.auc.live
      if (Date.now() < L.end) return
      clearInterval(timer)
      backend.mutate(E.code, d => {
        const l = d.auc.live; if (!l || l.pid !== L.pid || Date.now() < l.end) return
        const P = d.auc.prizes.find(x => x.id === l.pid)
        if (l.by && P) { P.win = l.by; P.price = l.high; d.auc.bal[l.by] = (d.auc.bal[l.by] ?? d.auc.start) - l.high }
        d.auc.live = null
      }).catch(() => {})
    }, 500)
    return () => clearInterval(timer)
  }, [E?.auc.live?.pid, E?.auc.live?.end])

  const enter = (code, meId, created) => {
    const s = { code, meId }; setSession(s); store.set('nv-session', s); setView('hub')
    if (created) { setTimeout(() => toast('Evento criado!', `Mande o código ${code} no grupo da família`), 400); askPermission() }
  }
  const leave = () => { setModal(null); setSession(null); store.set('nv-session', null); prev.current = null }

  if (!session) return HOME ? <HomePicker onEnter={enter} /> : <Entry onEnter={enter} />
  if (E === undefined) return <div className="app center-screen"><div className="spinner" /></div>
  if (E === null) return (
    <div className="app center-screen"><div className="card" style={{ margin: 20 }}>
      <h3>Evento não encontrado</h3><p className="mute">Ele pode ter sido apagado.</p>
      <button className="btn w" onClick={leave}>Voltar</button></div></div>
  )

  const meId = session.meId
  const me = E.people.find(p => p.id === meId)
  const go = v => {
    if (CEIA.includes(v)) { setCeiaTab(v); setView('ceia') } else setView(v)
    window.scrollTo(0, 0)
  }
  const act = fn => backend.mutate(E.code, fn).catch(e => { console.error(e); toast('Ops', 'Não salvou. Confira a internet.') })
  const openModal = c => setModal(c)
  const closeModal = () => setModal(null)
  const isOwner = DEMO || (!!uid && E.owner === uid)
  const openWho = () => openModal(
    <>
      <h3>{me?.name}</h3>
      {DEMO ? <>
        <p className="mute">Demonstração: escolha quem você quer ser para simular a família.</p>
        <ul className="list">{E.people.map(p => (
          <li key={p.id}><button className="li-btn" onClick={() => { const s = { ...session, meId: p.id }; setSession(s); store.set('nv-session', s); closeModal() }}>
            <Avatar id={p.id} /><span className="grow left">{p.name}</span>{p.id === meId && <span className="pill ok">Agora</span>}</button></li>
        ))}</ul>
      </> : <p className="mute">{isOwner ? `Você é o administrador deste ${FESTA}.` : HOME ? `Quem organiza: ${adminName(E)}.` : `Código do evento: ${E.code}`}</p>}
      {!isOwner && HOME && <button className="btn ghost w mt" onClick={() => { closeModal(); go('admin') }}>Sou o administrador</button>}
      <button className="btn ghost w mt" onClick={leave}>{HOME ? 'Trocar de pessoa' : 'Sair do evento'}</button>
    </>
  )
  const ctx = { E, me, meId, uid, isOwner, act, go, view, toast, openModal, closeModal, openWho, notif, setNotif, ceiaTab, setCeiaTab }
  const V = { hub: Hub, ...Screens.VIEWS }[view] || Hub

  return (
    <Ctx.Provider value={ctx}>
      <div className={'app has-tabs' + (HOME || NATIVE ? '' : ' has-ad')}><V /></div>
      <TabBar />
      <AdBar />
      {modal && <div className="modal" onClick={e => e.target === e.currentTarget && closeModal()}>
        <div className="sheet" role="dialog" aria-modal="true">
          <button className="x" onClick={closeModal} aria-label="Fechar">✕</button>
          {modal}
        </div>
      </div>}
      <div className={'toast' + (t ? ' on' : '')} role="status">
        {t && <><span className="ic" style={{ background: 'var(--red)' }}><Icon n="bell" /></span>
          <div><b>{t.title}</b><div className="mute sm">{t.body}</div></div></>}
      </div>
    </Ctx.Provider>
  )
}
