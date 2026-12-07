// Modo TV: mural de fotos com moldura, painel lateral, neve e lareira animada.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import qrcode from 'qrcode-generator'
import { Icon } from './icons'

const SITE = typeof location !== 'undefined' ? location.origin : ''
const FOTO_MS = 7000          // tempo de cada foto
const LAREIRA_A_CADA = 10     // a lareira entra a cada 10 fotos
const LAREIRA_MS = 40000      // e fica 40 segundos

/* ---------- Lareira (fogo em canvas) ---------- */
function Fogo() {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current; if (!cv) return
    const W = 90, H = 60
    const small = document.createElement('canvas'); small.width = W; small.height = H
    const sx = small.getContext('2d'); const img = sx.createImageData(W, H)
    const pal = Array.from({ length: 37 }, (_, i) => {
      const t = i / 36
      return [Math.min(255, 40 + t * 600), Math.max(0, Math.min(255, (t - 0.25) * 420)), Math.max(0, Math.min(255, (t - 0.7) * 700))]
    })
    const px = new Uint8Array(W * H)
    for (let x = 0; x < W; x++) px[(H - 1) * W + x] = 36
    const ctx = cv.getContext('2d')
    let raf, last = 0
    const step = ts => {
      raf = requestAnimationFrame(step)
      if (ts - last < 45) return
      last = ts
      for (let x = 0; x < W; x++) { const edge = Math.min(x, W - 1 - x) / (W * 0.18); px[(H - 1) * W + x] = Math.floor(Math.min(1, edge) * (26 + Math.random() * 11)) }
      for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) {
        const src = y * W + x, r = Math.floor(Math.random() * 3)
        const dst = src - W - r + 1
        if (dst >= 0) px[dst] = Math.max(0, px[src] - Math.floor(Math.random() * 2.6))
      }
      for (let i = 0; i < W * H; i++) {
        const v = px[i], c = pal[v]
        img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = v < 4 ? 0 : Math.min(255, (v - 3) * 14)
      }
      sx.putImageData(img, 0, 0)
      ctx.clearRect(0, 0, cv.width, cv.height)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(small, 0, 0, cv.width, cv.height)
    }
    const fit = () => { cv.width = cv.clientWidth; cv.height = cv.clientHeight }
    fit(); window.addEventListener('resize', fit)
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit) }
  }, [])
  return <canvas ref={ref} className="fire-cv" aria-hidden="true" />
}

function Lareira({ title }) {
  return (
    <div className="lareira" aria-label="Lareira de Natal">
      <div className="lar-wall" />
      <div className="lar-mantel">
        <div className="lar-garland">{Array.from({ length: 14 }, (_, i) => <span key={i} className={i % 3 === 0 ? 'b' : ''} />)}</div>
        <div className="lar-stockings">{['#8a1426', '#1f4d36', '#8a1426'].map((c, i) => (
          <svg key={i} viewBox="0 0 60 90" aria-hidden="true"><path d="M14 4h30v46c0 8 12 10 12 22 0 12-14 16-26 12L8 76C0 72 2 60 14 56z" fill={c} /><rect x="10" y="2" width="38" height="14" rx="4" fill="#fbfaf7" /></svg>
        ))}</div>
        <p className="lar-title">{title}</p>
      </div>
      <div className="lar-box">
        <div className="lar-glow" />
        <Fogo />
        <div className="lar-logs"><span /><span /></div>
      </div>
      <div className="lar-floor" />
    </div>
  )
}

/* ---------- Neve ---------- */
function Neve() {
  const flakes = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    left: Math.random() * 100, size: 3 + Math.random() * 5, dur: 9 + Math.random() * 10, delay: -Math.random() * 18, op: 0.35 + Math.random() * 0.5
  })), [])
  return <div className="neve" aria-hidden="true">{flakes.map((f, i) => <i key={i} style={{ left: f.left + '%', width: f.size, height: f.size, animationDuration: f.dur + 's', animationDelay: f.delay + 's', opacity: f.op }} />)}</div>
}

function QR({ text }) {
  const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }, [text])
  return <div className="tv-qr" dangerouslySetInnerHTML={{ __html: svg }} />
}

function Relogio({ date }) {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  const natal = new Date(new Date(date).getFullYear(), 11, 25, 0, 0, 0)
  const diff = natal - now
  let msg
  if (diff > 864e5) msg = `Faltam ${Math.ceil(diff / 864e5)} dias para o Natal`
  else if (diff > 0) { const h = Math.floor(diff / 36e5), m = Math.floor(diff / 6e4) % 60; msg = h ? `Faltam ${h}h ${String(m).padStart(2, '0')}min para a meia-noite` : `Faltam ${m} min para a meia-noite!` }
  else msg = 'Feliz Natal!'
  return <div className="tv-clock"><b>{now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b><span>{msg}</span></div>
}

/* ---------- Modo TV ---------- */
export default function ModoTV({ items, onClose, title, date, playlist }) {
  const [i, setI] = useState(0)
  const [count, setCount] = useState(0)
  const [fogo, setFogo] = useState(false)       // lareira automática no momento
  const [soFogo, setSoFogo] = useState(false)   // lareira fixa (escolhida)
  const [paused, setPaused] = useState(false)
  const [ui, setUi] = useState(true)
  const ref = useRef(null), hide = useRef(null)
  const n = items.length

  useEffect(() => { try { ref.current?.requestFullscreen?.() } catch { /* sem tela cheia */ } return () => { try { document.fullscreenElement && document.exitFullscreen() } catch { /* ok */ } } }, [])
  const poke = () => { setUi(true); clearTimeout(hide.current); hide.current = setTimeout(() => setUi(false), 3500) }
  useEffect(() => { poke(); return () => clearTimeout(hide.current) }, [])

  useEffect(() => {
    if (paused || soFogo) return
    if (fogo) { const t = setTimeout(() => setFogo(false), LAREIRA_MS); return () => clearTimeout(t) }
    if (!n) return
    const t = setTimeout(() => {
      const c = count + 1; setCount(c)
      if (c % LAREIRA_A_CADA === 0) setFogo(true)
      setI(x => (x + 1) % n)
    }, FOTO_MS)
    return () => clearTimeout(t)
  }, [i, paused, fogo, soFogo, n, count])

  const cur = n ? items[i % n] : null
  const showFire = soFogo || fogo || !n
  const [first, ...rest] = (title || 'Natal em Família').split(' ')
  return (
    <div className={'tv2' + (ui ? '' : ' hide-ui')} ref={ref} onMouseMove={poke} onClick={poke}>
      <div className="tv-stage">
        {showFire ? <Lareira title={title} /> : cur && <>
          <img key={'bg' + cur.key} src={cur.src} alt="" className="tv-bg" />
          <figure key={cur.key} className={'tv-frame ' + (i % 2 ? 'r' : 'l')}>
            <img src={cur.src} alt={cur.caption || 'Foto da família'} />
          </figure>
        </>}
        <Neve />
      </div>
      <aside className="tv-side">
        <p className="tv-kicker">{new Date(date).getFullYear()}</p>
        <h2 className="tv-title">{rest.length ? <>{first} {rest.slice(0, -1).join(' ')}<br /><em>{rest.at(-1)}</em></> : <em>{first}</em>}</h2>
        <Relogio date={date} />
        <div className="tv-cap2">
          {showFire ? <><b>Lareira acesa</b><span>Já já voltam as fotos</span></>
            : <><b>{cur?.caption || 'Nosso Natal'}</b>{n > 1 && <span>Foto {(i % n) + 1} de {n}</span>}</>}
        </div>
        <div className="tv-send"><QR text={SITE} /><div><b>Mande sua foto</b><span>Aponte a câmera e vá em Fotos › Natal 2026</span></div></div>
      </aside>
      <div className="tv-ctrl" onClick={e => e.stopPropagation()}>
        <button onClick={() => setPaused(p => !p)}>{paused ? 'Continuar' : 'Pausar'}</button>
        <button className={soFogo ? 'on' : ''} onClick={() => { setSoFogo(s => !s); setFogo(false) }}>{soFogo ? 'Voltar às fotos' : 'Só lareira'}</button>
        <a href={playlist || 'https://open.spotify.com/search/natal'} target="_blank" rel="noreferrer">Playlist de Natal</a>
        <button onClick={onClose} aria-label="Sair do modo TV"><Icon n="back" />Sair</button>
      </div>
    </div>
  )
}
