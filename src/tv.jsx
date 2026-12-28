// Modo TV: mural de fotos com moldura, painel da noite, neve e lareira.
// Feito para navegadores de TV: sem filtros pesados, fotos pré-carregadas antes de aparecer.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import qrcode from 'qrcode-generator'
import { Icon } from './icons'
import { RV } from './casa'

const SITE = typeof location !== 'undefined' ? location.origin : ''
const FOTO_MS = 5000          // tempo de cada foto
const TROCA_MS = 900          // duração da transição
const LAREIRA_A_CADA = RV ? 1e9 : 10 // a lareira entra a cada 10 fotos (no Réveillon, não)
const LAREIRA_MS = 40000      // e fica 40 segundos

/* ---------- Lareira (chamas desenhadas, sem pixel) ---------- */
function Lareira({ title }) {
  const flames = [
    { l: 18, w: 22, h: 62, d: 1.7, del: 0 }, { l: 32, w: 26, h: 80, d: 1.4, del: -0.4 }, { l: 47, w: 28, h: 92, d: 1.6, del: -0.9 },
    { l: 61, w: 24, h: 76, d: 1.3, del: -0.2 }, { l: 74, w: 20, h: 58, d: 1.8, del: -0.6 }, { l: 40, w: 18, h: 52, d: 1.2, del: -1.1 }, { l: 56, w: 16, h: 48, d: 1.5, del: -0.3 }
  ]
  const sparks = Array.from({ length: 14 }, (_, i) => ({ l: 28 + (i * 37) % 46, d: 2.4 + (i % 5) * 0.5, del: -(i * 0.37) }))
  return (
    <div className="lareira" aria-label="Lareira de Natal">
      <div className="lar-bricks" />
      <div className="lar-mantel">
        <p className="lar-title">{title}</p>
        <div className="lar-garland">{Array.from({ length: 16 }, (_, i) => <span key={i} className={i % 3 === 0 ? 'b' : ''} style={{ animationDelay: `${(i % 4) * 0.45}s` }} />)}</div>
        <div className="lar-stockings">{['#9e1a2e', '#1f5a3f', '#9e1a2e'].map((c, i) => (
          <svg key={i} viewBox="0 0 60 90" aria-hidden="true"><path d="M14 4h30v46c0 8 12 10 12 22 0 12-14 16-26 12L8 76C0 72 2 60 14 56z" fill={c} /><rect x="10" y="2" width="38" height="14" rx="4" fill="#f6f1e7" /></svg>
        ))}</div>
      </div>
      <div className="lar-box">
        <div className="lar-glow" />
        <div className="lar-fire">
          {flames.map((f, i) => <span key={i} className="flame" style={{ left: `${f.l}%`, width: `${f.w * 0.78}%`, animationDuration: `${f.d}s`, animationDelay: `${f.del}s`, '--s': (f.h / 44).toFixed(2) }} />)}
          {sparks.map((s, i) => <b key={'s' + i} className="spark" style={{ left: `${s.l}%`, animationDuration: `${s.d}s`, animationDelay: `${s.del}s` }} />)}
        </div>
        <div className="lar-logs"><span /><span /><span /></div>
      </div>
      <div className="lar-hearth" />
    </div>
  )
}

/* ---------- Neve ---------- */
function Neve() {
  const flakes = useMemo(() => Array.from({ length: 40 }, () => ({
    left: Math.random() * 100, size: 3 + Math.random() * 5, dur: 10 + Math.random() * 10, delay: -Math.random() * 20, op: 0.3 + Math.random() * 0.5
  })), [])
  return <div className="neve" aria-hidden="true">{flakes.map((f, i) => <i key={i} style={{ left: f.left + '%', width: f.size, height: f.size, animationDuration: f.dur + 's', animationDelay: f.delay + 's', opacity: f.op }} />)}</div>
}

/* ---------- Réveillon: brilhos caindo e fogos ---------- */
function Brilhos() {
  const bits = useMemo(() => Array.from({ length: 46 }, () => ({
    left: Math.random() * 100, w: 3 + Math.random() * 6, dur: 9 + Math.random() * 9, delay: -Math.random() * 18, op: 0.35 + Math.random() * 0.55, sq: Math.random() < 0.45
  })), [])
  return <div className="neve brilho" aria-hidden="true">{bits.map((f, i) => <i key={i} style={{ left: f.left + '%', width: f.w, height: f.sq ? f.w * 1.8 : f.w, borderRadius: f.sq ? 1 : '50%', animationDuration: f.dur + 's', animationDelay: f.delay + 's', opacity: f.op }} />)}</div>
}
function Fogos({ title }) {
  const bursts = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ x: 12 + (i * 37) % 76, y: 14 + (i * 23) % 46, s: 0.7 + (i % 3) * 0.3, d: (i * 0.53) % 3.2, c: ['#e6c983', '#ffffff', '#c9a24a', '#f4e3b5'][i % 4] })), [])
  return (
    <div className="fogos" aria-label="Fogos de artifício">
      {bursts.map((b, i) => <div key={i} className="burst" style={{ left: b.x + '%', top: b.y + '%', '--s': b.s, animationDelay: b.d + 's', color: b.c }}>
        {Array.from({ length: 16 }, (_, k) => <span key={k} style={{ transform: `rotate(${k * 22.5}deg)` }} />)}
      </div>)}
      <div className="fogos-t"><small>Feliz</small><b>{new Date().getMonth() === 0 ? new Date().getFullYear() : new Date().getFullYear() + 1}</b><em>{title}</em></div>
    </div>
  )
}

function QR({ text }) {
  const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }, [text])
  return <div className="tv-qr" dangerouslySetInnerHTML={{ __html: svg }} />
}

/* ---------- Painel da noite ---------- */
const mins = t => { const [h, m] = (t || '0:0').split(':').map(Number); return (h < 6 ? h + 24 : h) * 60 + m }
function Noite({ date, sched }) {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  const y = new Date(date).getFullYear()
  const alvo = RV ? new Date(y + 1, 0, 1, 0, 0, 0) : new Date(y, 11, 25, 0, 0, 0)
  const diff = alvo - now
  const fim = RV ? ` para ${y + 1}` : ' para a meia-noite'
  const msg = diff > 0 && diff <= 6 * 36e5
    ? (diff >= 36e5 ? `Faltam ${Math.floor(diff / 36e5)}h ${String(Math.floor(diff / 6e4) % 60).padStart(2, '0')}min${fim}` : diff >= 6e4 ? `Faltam ${Math.ceil(diff / 6e4)} min${fim}!` : `${Math.ceil(diff / 1e3)}…`)
    : diff > 0 ? (RV ? `Réveillon ${y + 1}` : 'Feliz Natal!') : (RV ? `Feliz ${y + 1}!` : 'Feliz Natal!')
  // O que está acontecendo agora e o que vem depois (pela hora do relógio)
  const list = [...(sched || [])].sort((a, b) => mins(a.t) - mins(b.t))
  const hNow = now.getHours(), nowMin = (hNow < 6 ? hNow + 24 : hNow) * 60 + now.getMinutes()
  let k = list.findIndex(x => mins(x.t) > nowMin)
  if (k === -1) k = list.length
  const agora = list[k - 1], depois = list[k]
  return <>
    <div className="tv-clock"><b>{now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b><span>{msg}</span></div>
    {(agora || depois) && <div className="tv-agenda">
      {agora && <div><small>Agora</small><b>{agora.title}</b></div>}
      {depois && <div><small>Às {depois.t}</small><b>{depois.title}</b></div>}
    </div>}
  </>
}

/* ---------- Modo TV ---------- */
export default function ModoTV({ items, onClose, title, date, playlist, sched }) {
  const n = items.length
  const [cur, setCur] = useState(0)
  const [prev, setPrev] = useState(null)
  const [count, setCount] = useState(0)
  const [fogo, setFogo] = useState(false)
  const [soFogo, setSoFogo] = useState(false)
  const [paused, setPaused] = useState(false)
  const [ui, setUi] = useState(true)
  const ref = useRef(null), hide = useRef(null), loaded = useRef(new Set())

  const full = () => { try { const r = ref.current?.requestFullscreen?.(); r?.catch?.(() => {}) } catch { /* sem tela cheia */ } }
  useEffect(() => { full(); return () => { try { document.fullscreenElement && document.exitFullscreen().catch(() => {}) } catch { /* ok */ } } }, [])
  const poke = () => { setUi(true); clearTimeout(hide.current); hide.current = setTimeout(() => setUi(false), 3500) }
  useEffect(() => { poke(); return () => clearTimeout(hide.current) }, [])

  // Pré-carrega uma foto e só troca quando ela já estiver pronta
  const preload = src => new Promise(res => {
    if (loaded.current.has(src)) return res(true)
    const im = new Image(); im.onload = () => { loaded.current.add(src); res(true) }; im.onerror = () => res(false); im.src = src
  })
  useEffect(() => { if (n) preload(items[0].src) }, [n])

  useEffect(() => {
    if (paused || soFogo) return
    if (fogo) { const t = setTimeout(() => setFogo(false), LAREIRA_MS); return () => clearTimeout(t) }
    if (n < 2) return
    let alive = true
    const next = (cur + 1) % n
    preload(items[next].src) // já começa a carregar a próxima
    const t = setTimeout(async () => {
      await preload(items[next].src)
      if (!alive) return
      const c = count + 1; setCount(c)
      if (c % LAREIRA_A_CADA === 0) { setFogo(true); setPrev(null); setCur(next); return }
      setPrev(cur); setCur(next)
      setTimeout(() => alive && setPrev(null), TROCA_MS + 100)
    }, FOTO_MS)
    return () => { alive = false; clearTimeout(t) }
  }, [cur, paused, fogo, soFogo, n, count])

  // Navegação manual (botões e controle remoto da TV)
  const [flash, setFlash] = useState(null)
  const flashT = useRef(null)
  const show = k => { setFlash(k); clearTimeout(flashT.current); flashT.current = setTimeout(() => setFlash(null), 1100) }
  const step = d => {
    if (n < 2) return
    setFogo(false); setSoFogo(false)
    const next = (cur + d + n) % n
    preload(items[next].src)
    setPrev(cur); setCur(next)
    setTimeout(() => setPrev(null), TROCA_MS + 100)
    show(d > 0 ? 'next' : 'prev')
  }
  const toggle = () => setPaused(p => { show(p ? 'play' : 'pause'); return !p })
  const stepRef = useRef(step); stepRef.current = step
  const toggleRef = useRef(toggle); toggleRef.current = toggle
  useEffect(() => {
    const onKey = e => {
      const k = e.key
      if (['ArrowRight', 'ArrowDown', 'PageDown', 'MediaTrackNext', 'MediaFastForward', 'ChannelDown'].includes(k)) { e.preventDefault(); stepRef.current(1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'MediaTrackPrevious', 'MediaRewind', 'ChannelUp'].includes(k)) { e.preventDefault(); stepRef.current(-1) }
      else if (['Enter', ' ', 'MediaPlayPause', 'MediaPlay', 'MediaPause', 'k', 'p'].includes(k) || e.keyCode === 13 || e.keyCode === 415 || e.keyCode === 19) { e.preventDefault(); toggleRef.current() }
      else return
      if (!document.fullscreenElement) full()
      poke()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const it = n ? items[cur % n] : null
  const pv = prev != null && n ? items[prev % n] : null
  const showFire = soFogo || fogo || !n
  const FX = RV ? Brilhos : Neve
  const Show = RV ? Fogos : Lareira
  const [first, ...rest] = (title || (RV ? 'Réveillon em Família' : 'Natal em Família')).split(' ')
  return (
    <div className={'tv2' + (ui ? '' : ' hide-ui')} ref={ref} onMouseMove={poke} onClick={poke}>
      <div className="tv-stage">
        {showFire ? <Show title={title} /> : <>
          {pv && <figure key={'p' + pv.key + prev} className={'tv-frame out ' + (prev % 2 ? 'r' : 'l')}><img src={pv.src} alt="" /></figure>}
          {it && <figure key={'c' + it.key + cur} className={'tv-frame in ' + (cur % 2 ? 'r' : 'l')}><img src={it.src} alt={it.caption || 'Foto da família'} /></figure>}
        </>}
        <FX />
        {paused && !showFire && <div className="tv-paused">❚❚ Pausado</div>}
        {flash && <div className="tv-flash" key={flash + cur}>{{ next: '▶▶', prev: '◀◀', pause: '❚❚', play: '▶' }[flash]}</div>}
      </div>
      <aside className="tv-side">
        <p className="tv-kicker">{RV ? `Réveillon · ${new Date(date).getFullYear() + 1}` : `Noite de Natal · ${new Date(date).getFullYear()}`}</p>
        <h2 className="tv-title">{rest.length ? <>{first} {rest.slice(0, -1).join(' ')}<br /><em>{rest.at(-1)}</em></> : <em>{first}</em>}</h2>
        <Noite date={date} sched={sched} />
        <div className="tv-cap2">
          {showFire ? <b>Aproveite a noite com quem você ama</b>
            : <><b>{it?.caption || (RV ? 'Nossa virada' : 'Nosso Natal')}</b>{n > 1 && <span>{(cur % n) + 1} de {n}</span>}</>}
        </div>
        <div className="tv-send"><QR text={SITE} /><div><b>Mande sua foto</b><span>Aponte a câmera do celular</span></div></div>
      </aside>
      <div className="tv-ctrl" onClick={e => e.stopPropagation()}>
        <button onClick={full}>Tela cheia</button>
        <button onClick={() => step(-1)} aria-label="Foto anterior">◀ Voltar</button>
        <button onClick={toggle}>{paused ? '▶ Continuar' : '❚❚ Pausar'}</button>
        <button onClick={() => step(1)} aria-label="Próxima foto">Pular ▶</button>
        <button className={soFogo ? 'on' : ''} onClick={() => { setSoFogo(s => !s); setFogo(false) }}>{soFogo ? 'Voltar às fotos' : RV ? 'Só fogos' : 'Só lareira'}</button>
        <a href={playlist || (RV ? 'https://open.spotify.com/search/reveillon' : 'https://open.spotify.com/search/natal')} target="_blank" rel="noreferrer">Playlist</a>
        <button onClick={onClose} aria-label="Sair do modo TV"><Icon n="back" />Sair</button>
      </div>
    </div>
  )
}
