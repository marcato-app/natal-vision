import React, { useContext, useEffect, useRef, useState } from 'react'
import { useApp, Header, Avatar, nameOf, adminName, DEFAULT_NOTIF, EmbedCtx } from './App'
import { backend, DEMO, rid } from './backend'
import {
  fmt, CATS, DIETS, GROUPS, REWARD, REWARD_MAX, schedKey, drawSecret, bingoCard, hasBingo, bingoLetter,
  DESAFIOS, MIMICA, QUIZ
} from './lib'
import { NATIVE, ADSENSE, showRewarded, askPermission, notifyNow } from './native'
import { Icon } from './icons'
import { HOME, ALBUM_2025, foto, RV } from './casa'
import { zipSync } from 'fflate'
import ModoTV from './tv'

function Screen({ title, sub, children }) {
  const embedded = useContext(EmbedCtx)
  if (embedded) return <>{children}</>
  return <><Header title={title} sub={sub} /><main className="main">{children}</main></>
}
const pick = a => a[Math.floor(Math.random() * a.length)]
const addPoints = (d, id, n) => { d.game.points[id] = (d.game.points[id] || 0) + n }

function Confirm({ text, sub, ok, onOk }) {
  const { closeModal } = useApp()
  return <><h3>{text}</h3>{sub && <p className="mute">{sub}</p>}
    <div className="row mt"><button className="btn ghost grow" onClick={closeModal}>Cancelar</button>
      <button className="btn grow" onClick={() => { onOk(); closeModal() }}>{ok}</button></div></>
}

function Chips({ value, onChange, options = DIETS }) {
  return <div className="chips">{options.map(o => {
    const on = value.includes(o)
    return <button key={o} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange(on ? value.filter(x => x !== o) : [...value, o])}>{o}</button>
  })}</div>
}

/* ================= Amigo secreto ================= */
function Amigo() {
  const { E, meId, act, isOwner, toast, openModal } = useApp()
  const s = E.secret
  const [toId, setToId] = useState(null)
  const [lim, setLim] = useState(s.limit)
  const [ex, setEx] = useState(['', ''])
  const [wish, setWish] = useState(s.wishes[meId] || '')
  useEffect(() => { setWish(s.wishes[meId] || '') }, [meId])
  useEffect(() => (s.drawn ? backend.watchSecret(E.code, meId, setToId) : undefined), [s.drawn, meId, E.code])
  const players = E.people.filter(p => p.rsvp !== 'nao')

  const draw = async () => {
    const r = drawSecret(E.people, s.exclusions)
    if (r.error) return toast('Não deu para sortear', r.error)
    await backend.setSecrets(E.code, r.map)
    act(d => { d.secret.drawn = true; d.secret.limit = +lim || 0; d.secret.seen = {} })
  }

  if (!s.drawn) return (
    <Screen title="Amigo secreto">
      {GROUPS.map(g => {
        const list = players.filter(p => (p.group || 'Adultos') === g)
        if (!list.length) return null
        return <div className="card" key={g}><h3>{g} · {list.length}</h3>
          <ul className="list">{list.map(p => <li key={p.id}><Avatar id={p.id} /><span className="grow">{p.name}</span>{p.id === meId && <span className="pill ok">Você</span>}</li>)}</ul></div>
      })}
      <p className="mute sm center">Quem disse que não vai fica fora do sorteio. O grupo de cada um se muda em Presença; grupo com menos de 3 pessoas sorteia junto com os adultos.</p>
      <div className="card">
        <h3>Quem não pode se tirar</h3>
        <p className="mute m0">Casais, irmãos ou quem trocou presente no ano passado.</p>
        <ul className="list">{s.exclusions.map(([a, b], i) => (
          <li key={i}><span className="grow">{nameOf(E, a)} ✕ {nameOf(E, b)}</span>
            {isOwner && <button className="btn ghost sm-btn" onClick={() => act(d => d.secret.exclusions.splice(i, 1))}>Remover</button>}</li>
        ))}</ul>
        {isOwner && <div className="row mt">
          {[0, 1].map(k => <select key={k} aria-label={'Pessoa ' + (k + 1)} value={ex[k]} onChange={e => setEx(k ? [ex[0], e.target.value] : [e.target.value, ex[1]])}>
            <option value="">Escolha</option>{players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>)}
          <button className="btn g" disabled={!ex[0] || !ex[1] || ex[0] === ex[1]} onClick={() => { act(d => d.secret.exclusions.push(ex)); setEx(['', '']) }}>+</button>
        </div>}
      </div>
      <div className="card">
        <label htmlFor="lim" className="mt0">Valor do presente (até)</label>
        <input id="lim" type="number" inputMode="numeric" value={lim} onChange={e => setLim(e.target.value)} disabled={!isOwner} />
        {isOwner
          ? <button className="btn w mt" onClick={draw}>Sortear agora</button>
          : <p className="mute">O sorteio será feito por {adminName(E)} na hora certa. Você recebe um aviso quando sair.</p>}
        <p className="mute sm">Ninguém tira a si mesmo e cada pessoa só vê o próprio resultado.</p>
      </div>
    </Screen>
  )

  const seen = s.seen[meId]
  return (
    <Screen title="Amigo secreto">
      {toId === null && players.some(p => p.id === meId) && <div className="card"><p className="m0">Carregando seu resultado…</p></div>}
      {toId && <button className="reveal" onClick={() => !seen && act(d => { d.secret.seen[meId] = true })}>
        {seen ? <><div className="o85">Você tirou</div><div className="big">{nameOf(E, toId)}</div><div className="o85">Presente de até {fmt(s.limit)}</div></>
          : <><div className="o85">Toque para revelar quem você tirou</div><div className="big"><Icon n="gift" /></div><div className="o85 sm">Confira se ninguém está olhando</div></>}
      </button>}
      {toId && seen && <div className="card mt"><h3>Lista de desejos de {nameOf(E, toId)}</h3><p className="m0">{s.wishes[toId] || 'Ainda não escreveu nada.'}</p></div>}
      <div className="card mt"><h3>Sua lista de desejos</h3><p className="mute m0">Quem te tirou vai ver isso.</p>
        <div className="row mt"><input value={wish} onChange={e => setWish(e.target.value)} placeholder="Tamanho, cor, ideias…" aria-label="Sua lista de desejos" />
          <button className="btn g" onClick={() => { act(d => { d.secret.wishes[meId] = wish.trim() }); toast('Salvo', 'Lista de desejos atualizada') }}>Salvar</button></div></div>
      <div className="card"><h3>Quem já viu o resultado</h3>
        <ul className="list">{players.map(p => <li key={p.id}><Avatar id={p.id} /><span className="grow">{p.name}</span><span className={'pill ' + (s.seen[p.id] ? 'ok' : 'no')}>{s.seen[p.id] ? 'Já viu' : 'Ainda não'}</span></li>)}</ul></div>
      {isOwner && <button className="btn ghost w" onClick={() => openModal(<Confirm text="Refazer o sorteio?" sub="Todo mundo vai precisar ver o resultado de novo." ok="Refazer" onOk={() => act(d => { d.secret.drawn = false; d.secret.seen = {} })} />)}>Refazer sorteio</button>}
    </Screen>
  )
}

/* ================= Presença ================= */
function Presenca() {
  const { E, meId, act } = useApp()
  const me = E.people.find(p => p.id === meId)
  const upd = patch => act(d => { const p = d.people.find(x => x.id === meId); if (p) Object.assign(p, patch) })
  const yes = E.people.filter(p => p.rsvp === 'sim')
  const total = yes.reduce((s, p) => s + 1 + (+p.guests || 0), 0)
  const diets = {}
  E.people.filter(p => p.rsvp !== 'nao').forEach(p => (p.diet || []).forEach(d => (diets[d] ||= []).push(p.name)))
  const label = { sim: 'Vou', talvez: 'Talvez', nao: 'Não vou' }
  if (!me) return <Screen title="Presença"><p className="mute">Você não está na lista deste evento.</p></Screen>
  return (
    <Screen title="Presença">
      <div className="card"><div className="mute">Confirmados</div><div className="big">{total} pessoas</div>
        <div className="mute">{yes.length} confirmaram, com {total - yes.length} acompanhante(s)</div></div>
      <div className="card">
        <h3>E você, vai?</h3>
        <div className="seg">{['sim', 'talvez', 'nao'].map(r => <button key={r} className={me.rsvp === r ? 'on' : ''} onClick={() => upd({ rsvp: r })}>{label[r]}</button>)}</div>
        <label>Acompanhantes</label>
        <div className="row"><button className="btn ghost" aria-label="Menos" onClick={() => upd({ guests: Math.max(0, (+me.guests || 0) - 1) })}>−</button>
          <b className="stepper">{me.guests || 0}</b>
          <button className="btn ghost" aria-label="Mais" onClick={() => upd({ guests: (+me.guests || 0) + 1 })}>+</button></div>
        <label>Restrições alimentares</label>
        <Chips value={me.diet || []} onChange={v => upd({ diet: v })} />
        <label htmlFor="grp">Grupo do amigo secreto</label>
        <select id="grp" value={me.group || 'Adultos'} onChange={e => upd({ group: e.target.value })}>{GROUPS.map(g => <option key={g}>{g}</option>)}</select>
      </div>
      {Object.keys(diets).length > 0 && <div className="card"><h3>Restrições na família</h3>
        <ul className="list">{Object.entries(diets).map(([d, n]) => <li key={d}><span className="grow"><b className="fw6">{d}</b><div className="mute">{n.join(', ')}</div></span></li>)}</ul></div>}
      <div className="card"><h3>Lista</h3>
        <ul className="list">{E.people.map(p => <li key={p.id}><Avatar id={p.id} /><span className="grow">{p.name}{+p.guests > 0 && <span className="mute"> +{p.guests}</span>}</span>
          <span className={'pill ' + (p.rsvp === 'sim' ? 'ok' : p.rsvp === 'nao' ? 'no' : 'maybe')}>{label[p.rsvp] || 'Talvez'}</span></li>)}</ul></div>
    </Screen>
  )
}

/* ================= Pratos ================= */
function Pratos() {
  const { E, meId, act, isOwner, toast, openModal } = useApp()
  const [f, setF] = useState({ name: '', cat: CATS[1] })
  const menu = E.menu || []
  const votes = m => m.votes || []
  const voters = new Set(menu.flatMap(votes)).size
  const mine = menu.filter(m => votes(m).includes(meId)).length
  const top = [...menu].filter(m => votes(m).length && !m.ok).sort((a, b) => votes(b).length - votes(a).length).slice(0, 5)
  const confirmed = menu.filter(m => m.ok)
  const toggleOk = id => act(d => { const m = (d.menu || []).find(x => x.id === id); if (m) m.ok = !m.ok })
  const max = Math.max(1, ...menu.map(m => votes(m).length))
  const diets = {}
  E.people.filter(p => p.rsvp !== 'nao').forEach(p => (p.diet || []).forEach(d => (diets[d] ||= []).push(p.name)))
  const toggle = id => act(d => {
    const m = (d.menu || []).find(x => x.id === id); if (!m) return
    m.votes = m.votes || []
    const i = m.votes.indexOf(meId); if (i >= 0) m.votes.splice(i, 1); else m.votes.push(meId)
  })
  const add = () => {
    const n = f.name.trim(); if (!n) return
    if (menu.some(m => m.name.toLowerCase() === n.toLowerCase())) return toast('Já tem essa opção', 'Procure na lista e vote nela')
    act(d => { (d.menu ||= []).push({ id: rid(), cat: f.cat, name: n, votes: [meId], by: meId }) })
    setF({ ...f, name: '' }); toast('Opção adicionada', `${n} já tem o seu voto`)
  }
  return (
    <Screen title="Cardápio">
      <div className="card vote-head">
        <div className="grow"><b>Vote no que você quer na ceia</b>
          <span className="block sm mute">{mine ? `Você votou em ${mine} ${mine === 1 ? 'opção' : 'opções'}` : 'Toque em "Quero" nas opções que você quer'} · {voters} {voters === 1 ? 'pessoa votou' : 'pessoas votaram'}</span></div>
      </div>
      {confirmed.length > 0 && <div className="card confirmed"><h3 className="card-t">Já confirmado na ceia</h3>
        <div className="chips">{confirmed.map(m => <span key={m.id} className="chip on"><Icon n="check" />{m.name}</span>)}</div>
        <p className="sm mute m0 mt">Continue votando nas outras opções: os mais votados entram também.</p></div>}
      {top.length > 0 && <div className="card"><h3 className="card-t">Mais votados</h3>
        {top.map((m, i) => <div key={m.id} className="rank-row"><span className="pos">{i + 1}º</span>
          <div className="grow"><div className="row nowrap-row"><span className="grow fw6">{m.name}</span><b className="num">{votes(m).length}</b></div>
            <div className="prog thin"><i style={{ width: `${votes(m).length / max * 100}%` }} /></div></div></div>)}
      </div>}
      {Object.keys(diets).length > 0 && <div className="card warn sm"><b>Restrições na família:</b> {Object.entries(diets).map(([d, n]) => `${d} (${n.join(', ')})`).join(' · ')}</div>}
      {CATS.map(c => {
        const items = menu.filter(m => m.cat === c).sort((a, b) => votes(b).length - votes(a).length)
        if (!items.length) return null
        return <div className="card" key={c}><h3 className="card-t">{c}</h3>
          <ul className="list">{items.map(m => {
            const on = votes(m).includes(meId)
            return <li key={m.id}>
              <div className="grow"><b className="fw6">{m.name}</b>{m.ok && <span className="pill ok" style={{ marginLeft: 6 }}>Vai ter</span>}
                <div className="voters">{votes(m).length ? <>{votes(m).slice(0, 5).map(v => <Avatar key={v} id={v} size={22} />)}<span className="sm mute">{votes(m).length} {votes(m).length === 1 ? 'voto' : 'votos'}</span></> : <span className="sm mute">Sem votos ainda</span>}</div></div>
              {isOwner && <button className={'icon-btn sm' + (m.ok ? ' ok-on' : '')} aria-label={(m.ok ? 'Desmarcar ' : 'Confirmar ') + m.name} aria-pressed={!!m.ok} onClick={() => toggleOk(m.id)}><Icon n="check" /></button>}
              {isOwner && <button className="icon-btn sm" aria-label={'Remover ' + m.name} onClick={() => openModal(<Confirm text={`Tirar ${m.name} do cardápio?`} sub="Os votos dessa opção somem." ok="Tirar" onOk={() => act(d => { d.menu = (d.menu || []).filter(x => x.id !== m.id) })} />)}><Icon n="trash" /></button>}
              <button className={'vote' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggle(m.id)}>{on ? <><Icon n="check" />Votei</> : 'Quero'}</button>
            </li>
          })}</ul>
        </div>
      })}
      <div className="card"><h3 className="card-t">Sugerir outra opção</h3>
        <label htmlFor="dn">Prato ou bebida</label><input id="dn" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Ex.: Lasanha" />
        <label htmlFor="dc">Categoria</label><select id="dc" value={f.cat} onChange={e => setF({ ...f, cat: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select>
        <button className="btn w mt" onClick={add}><Icon n="plus" />Adicionar e votar</button></div>
    </Screen>
  )
}


/* ================= Programação ================= */
function Programa() {
  const { E, act, isOwner, toast } = useApp()
  const [t, setT] = useState('21:00'); const [n, setN] = useState('')
  const [pl, setPl] = useState(E.place); const [dt, setDt] = useState(E.date)
  const sorted = [...E.sched].sort((a, b) => schedKey(a.t).localeCompare(schedKey(b.t)))
  return (
    <Screen title="Programação">
      <div className="card"><h3>{new Date(E.date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        <ul className="list">{sorted.map(x => <li key={x.id}><span className="time">{x.t}</span><span className="grow">{x.title}</span>
          <button className="btn ghost sm-btn" aria-label={'Remover ' + x.title} onClick={() => act(d => { d.sched = d.sched.filter(y => y.id !== x.id) })}>✕</button></li>)}</ul></div>
      <div className="card"><h3>Novo momento</h3>
        <div className="row"><input type="time" value={t} onChange={e => setT(e.target.value)} style={{ maxWidth: 130 }} aria-label="Horário" />
          <input value={n} onChange={e => setN(e.target.value)} placeholder="Ex.: Oração" aria-label="Momento" /></div>
        <button className="btn g w mt" onClick={() => { if (!n.trim()) return; act(d => d.sched.push({ id: rid(), t, title: n.trim() })); setN('') }}>Adicionar</button></div>
      {isOwner && <div className="card"><h3>Local e horário da ceia</h3>
        <label htmlFor="pl">Local</label><input id="pl" value={pl} onChange={e => setPl(e.target.value)} />
        <label htmlFor="dt">Data e hora</label><input id="dt" type="datetime-local" value={dt} onChange={e => setDt(e.target.value)} />
        <button className="btn ghost w mt" onClick={() => { act(d => { d.place = pl.trim() || d.place; d.date = dt || d.date }); toast('Salvo', 'Todo mundo já vê a mudança') }}>Salvar</button></div>}
    </Screen>
  )
}

/* ================= Vaquinha ================= */
function Vaquinha() {
  const { E, meId, act, isOwner, toast } = useApp()
  const [v, setV] = useState(E.pay.value); const [pix, setPix] = useState(E.pay.pix)
  const n = E.people.length, paid = E.people.filter(p => E.pay.paid[p.id]).length
  const tot = n * E.pay.value, got = paid * E.pay.value
  const copy = () => navigator.clipboard?.writeText(E.pay.pix).then(() => toast('Chave Pix copiada', 'Cole no app do seu banco'), () => toast('Não deu para copiar', 'Selecione a chave e copie'))
  return (
    <Screen title="Vaquinha">
      <div className="card"><div className="mute">Arrecadado</div>
        <div className="big">{fmt(got)} <span className="mute nowrap" style={{ fontSize: 18 }}>de {fmt(tot)}</span></div>
        <div className="prog"><i style={{ width: `${tot ? got / tot * 100 : 0}%` }} /></div>
        <div className="mute">{paid} de {n} pagaram · {fmt(E.pay.value)} por pessoa</div></div>
      <div className="card"><h3>Pagar com Pix</h3>
        <p className="mute m0">O app só anota quem pagou. O dinheiro vai direto para a chave de quem organizou.</p>
        {E.pay.pix ? <div className="row mt"><code className="pix grow">{E.pay.pix}</code><button className="btn g" onClick={copy}>Copiar</button></div>
          : <p className="mute">Chave Pix ainda não cadastrada.</p>}
        {!E.pay.paid[meId] && <button className="btn w mt" onClick={() => { act(d => { d.pay.paid[meId] = true }); toast('Valeu!', 'Marcado como pago') }}>Já paguei</button>}
      </div>
      {isOwner && <div className="card"><h3>Configurar</h3>
        <label htmlFor="pix">Chave Pix</label><input id="pix" value={pix} onChange={e => setPix(e.target.value)} placeholder="E-mail, celular ou chave aleatória" />
        <label htmlFor="pv">Valor por pessoa</label><input id="pv" type="number" inputMode="numeric" value={v} onChange={e => setV(e.target.value)} />
        <button className="btn ghost w mt" onClick={() => { act(d => { d.pay.value = Math.max(0, +v || 0); d.pay.pix = pix.trim() }); toast('Salvo', 'Vaquinha atualizada') }}>Salvar</button></div>}
      <div className="card"><h3>Quem já pagou</h3>
        <ul className="list">{E.people.map(p => <li key={p.id}><Avatar id={p.id} /><span className="grow">{p.name}</span>
          <button className={'pill ' + (E.pay.paid[p.id] ? 'ok' : 'no')} disabled={!isOwner} onClick={() => act(d => { d.pay.paid[p.id] = !d.pay.paid[p.id] })}>{E.pay.paid[p.id] ? 'Pago ✓' : 'Pendente'}</button></li>)}</ul>
        {isOwner && <button className="btn w mt" disabled={paid === n} onClick={() => {
          const faltam = E.people.filter(p => !E.pay.paid[p.id]).map(p => p.name).join(', ')
          const txt = `Lembrete da vaquinha do ${E.name}: ${fmt(E.pay.value)} no Pix ${E.pay.pix}. Faltam: ${faltam}`
          window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank')
        }}>Cobrar no WhatsApp ({n - paid})</button>}
      </div>
    </Screen>
  )
}

/* ================= Brincadeiras ================= */
function Jogos() {
  const { E, meId, act, toast } = useApp()
  const [tab, setTab] = useState('roleta')
  const players = E.people.filter(p => p.rsvp !== 'nao')
  return (
    <Screen title="Brincadeiras">
      <div className="tabs">{[['roleta', 'Roleta do desafio'], ['mimica', 'Mímica'], ['quiz', 'Quiz de Natal']].map(([k, l]) =>
        <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'roleta' && <Roleta players={players} />}
      {tab === 'mimica' && <Mimica players={players} />}
      {tab === 'quiz' && <Quiz />}
      <p className="proto">Cada acerto ou desafio cumprido vale 1 ponto no Ranking.</p>
    </Screen>
  )
}
function Roleta({ players }) {
  const { act, toast } = useApp()
  const [rot, setRot] = useState(0); const [res, setRes] = useState(null); const [spin, setSpin] = useState(false)
  const n = Math.max(players.length, 1), seg = 360 / n
  const go = () => {
    const k = Math.floor(Math.random() * n)
    const target = rot + 1440 + (360 - ((k + 0.5) * seg)) - (rot % 360)
    setRot(target); setSpin(true); setRes(null)
    setTimeout(() => { setRes({ p: players[k], d: pick(DESAFIOS) }); setSpin(false) }, 3300)
  }
  return <div className="card center">
    <svg className="wheel" viewBox="-110 -110 220 220" style={{ transform: `rotate(${rot}deg)` }} aria-label="Roleta">
      {players.map((p, i) => {
        const a1 = (i * seg - 90) * Math.PI / 180, a2 = ((i + 1) * seg - 90) * Math.PI / 180, m = ((i + 0.5) * seg - 90) * Math.PI / 180
        return <g key={p.id}><path d={`M0 0L${100 * Math.cos(a1)} ${100 * Math.sin(a1)}A100 100 0 ${seg > 180 ? 1 : 0} 1 ${100 * Math.cos(a2)} ${100 * Math.sin(a2)}Z`} fill={i % 2 ? '#0f5132' : '#c8102e'} stroke="#fff" strokeWidth="2" />
          <text x={62 * Math.cos(m)} y={62 * Math.sin(m)} fill="#fff" fontSize="11" fontWeight="600" textAnchor="middle" dominantBaseline="middle">{p.name.split(' ')[0]}</text></g>
      })}
      <circle r="14" fill="#d4a72c" />
    </svg>
    <div className="pointer">▲</div>
    <div className="spin-res">{res ? <><b>{res.p.name}</b><br />{res.d}</> : <span className="mute">Gire para sortear quem paga o desafio</span>}</div>
    {res ? <div className="row"><button className="btn ghost grow" onClick={() => setRes(null)}>Não cumpriu</button>
      <button className="btn g grow" onClick={() => { act(d => addPoints(d, res.p.id, 1)); toast('+1 ponto', res.p.name); setRes(null) }}>Cumpriu (+1)</button></div>
      : <button className="btn w" disabled={spin || players.length < 2} onClick={go}>{spin ? 'Girando…' : 'Girar roleta'}</button>}
  </div>
}
function Mimica({ players }) {
  const { meId, act, toast } = useApp()
  const [w, setW] = useState(null); const [s, setS] = useState(60); const t = useRef(null)
  useEffect(() => () => clearInterval(t.current), [])
  const start = () => {
    clearInterval(t.current); setW(pick(MIMICA)); setS(60)
    t.current = setInterval(() => setS(x => { if (x <= 1) { clearInterval(t.current); return 0 } return x - 1 }), 1000)
  }
  const hit = id => { clearInterval(t.current); act(d => { addPoints(d, id, 1); addPoints(d, meId, 1) }); toast('Acertou!', '+1 para quem acertou e +1 para você'); setW(null) }
  return <>
    <div className="lot center"><div className="o85">Faça a mímica de</div><div className="big">{w || 'Toque em sortear'}</div>
      <span className={'timer' + (s <= 10 && w ? ' hot' : '')}>{w ? (s ? s + 's' : 'Tempo!') : '60s'}</span></div>
    {w ? <div className="card"><h3>Quem acertou?</h3><div className="chips">{players.filter(p => p.id !== meId).map(p => <button key={p.id} className="chip" onClick={() => hit(p.id)}>{p.name}</button>)}</div></div>
      : <button className="btn w" onClick={start}>Sortear palavra e iniciar 60s</button>}
  </>
}
function Quiz() {
  const { meId, act, toast } = useApp()
  const [q, setQ] = useState(0); const [pts, setPts] = useState(0)
  if (q >= QUIZ.length) return <div className="card center"><div className="mute">Sua pontuação</div><div className="big">{pts} de {QUIZ.length}</div>
    <button className="btn w mt" onClick={() => { setQ(0); setPts(0) }}>Jogar de novo</button></div>
  const [txt, opts, right] = QUIZ[q]
  const answer = i => {
    if (i === right) { setPts(pts + 1); act(d => addPoints(d, meId, 1)); toast('Acertou!', '+1 ponto') } else toast('Errou', 'Resposta: ' + opts[right])
    setQ(q + 1)
  }
  return <div className="card"><div className="mute">Pergunta {q + 1} de {QUIZ.length} · {pts} acertos</div>
    <h3 className="q">{txt}</h3>{opts.map((o, i) => <button key={o} className="btn ghost w left mb" onClick={() => answer(i)}>{o}</button>)}</div>
}

/* ================= Bingo ================= */
function Bingo() {
  const { E, meId, act, isOwner, openModal, toast } = useApp()
  const B = E.bingo
  const card = bingoCard(E.code, meId, B.round)
  const last = B.drawn.at(-1)
  const can = hasBingo(card, B.drawn)
  const next = () => act(d => {
    if (d.bingo.winner || d.bingo.drawn.length >= 75) return
    const left = Array.from({ length: 75 }, (_, i) => i + 1).filter(x => !d.bingo.drawn.includes(x))
    d.bingo.drawn.push(pick(left))
  })
  const shout = () => act(d => {
    if (d.bingo.winner) return
    if (hasBingo(bingoCard(d.code, meId, d.bingo.round), d.bingo.drawn)) { d.bingo.winner = meId; addPoints(d, meId, 3) }
  })
  return (
    <Screen title={RV ? 'Bingo da virada' : 'Bingo de Natal'}>
      <div className="lot center">
        {B.winner ? <><div className="o85">Rodada {B.round}</div><div className="big">BINGO de {nameOf(E, B.winner)}!</div><div className="o85">+3 pontos no Ranking</div></>
          : last ? <><div className="o85">Última bola · {B.drawn.length} de 75</div><div className="ball">{bingoLetter(last)}<b>{last}</b></div></>
            : <><div className="o85">Rodada {B.round}</div><div className="big">Esperando a primeira bola</div></>}
      </div>
      {isOwner && !B.winner && <button className="btn w mb" onClick={next} disabled={B.drawn.length >= 75}>Sortear bola</button>}
      <div className="card">
        <div className="bingo">{'BINGO'.split('').map(l => <b key={l} className="bh">{l}</b>)}
          {card.flat().map((n, i) => <span key={i} className={'bc' + (n === 0 || B.drawn.includes(n) ? ' hit' : '') + (n === last ? ' last' : '')}>{n === 0 ? '★' : n}</span>)}</div>
        <button className="btn w mt big-btn" disabled={!can || !!B.winner} onClick={shout}>{B.winner ? 'Rodada encerrada' : can ? 'BINGO!' : 'Complete uma linha, coluna ou diagonal'}</button>
        <p className="mute sm center">Os números marcam sozinhos quando são sorteados.</p>
      </div>
      {B.drawn.length > 0 && <div className="card"><h3>Bolas sorteadas</h3><div className="drawn">{[...B.drawn].sort((a, b) => a - b).map(n => <span key={n}>{n}</span>)}</div></div>}
      {isOwner && <button className="btn ghost w" onClick={() => openModal(<Confirm text="Começar nova rodada?" sub="Todo mundo recebe uma cartela nova." ok="Nova rodada" onOk={() => act(d => { d.bingo = { drawn: [], winner: null, round: d.bingo.round + 1 } })} />)}>Nova rodada</button>}
    </Screen>
  )
}

/* ================= Leilão ================= */
function WebRewardAd({ onDone }) {
  const [s, setS] = useState(5)
  useEffect(() => { const t = setInterval(() => setS(x => Math.max(0, x - 1)), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { if (ADSENSE) try { (window.adsbygoogle = window.adsbygoogle || []).push({}) } catch { /* bloqueador */ } }, [])
  return <>
    <h3>Anúncio premiado</h3>
    <div className="adbox">{ADSENSE
      ? <ins className="adsbygoogle" style={{ display: 'block', width: '100%', height: 250 }} data-ad-client={ADSENSE.client} data-ad-slot={ADSENSE.slot} data-ad-format="rectangle" />
      : <span><b>AD</b><br />Espaço do anúncio</span>}</div>
    <button className="btn g w mt" disabled={s > 0} onClick={onDone}>{s > 0 ? `Aguarde ${s}s` : `Pegar +${fmt(REWARD)}`}</button>
  </>
}
function Leilao() {
  const { E, meId, act, isOwner, openModal, closeModal, toast } = useApp()
  const A = E.auc, L = A.live
  const bal = id => A.bal[id] ?? A.start
  const [, tick] = useState(0)
  useEffect(() => { if (!L) return; const t = setInterval(() => tick(x => x + 1), 250); return () => clearInterval(t) }, [L?.pid])
  const P = L && A.prizes.find(x => x.id === L.pid)
  const left = L ? Math.max(0, Math.ceil((L.end - Date.now()) / 1000)) : 0
  const used = A.rewards?.[meId] || 0
  const players = E.people.filter(p => p.rsvp !== 'nao')

  const bid = (who, v) => act(d => {
    const l = d.auc.live; if (!l || Date.now() > l.end) return
    const pr = d.auc.prizes.find(x => x.id === l.pid)
    const nh = l.by ? l.high + v : pr.min
    if (l.by === who || nh > (d.auc.bal[who] ?? d.auc.start)) return
    l.high = nh; l.by = who
    if (l.end - Date.now() < 10000) l.end = Date.now() + 10000
  })
  const reward = async () => {
    const give = () => { act(d => { const r = (d.auc.rewards ||= {}); if ((r[meId] || 0) >= REWARD_MAX) return; r[meId] = (r[meId] || 0) + 1; d.auc.bal[meId] = (d.auc.bal[meId] ?? d.auc.start) + REWARD }); toast('Saldo turbinado!', `+${fmt(REWARD)} para o leilão`) }
    if (NATIVE) { const ok = await showRewarded(); if (ok) give(); else toast('Anúncio indisponível', 'Tente de novo em instantes') }
    else openModal(<WebRewardAd onDone={() => { give(); closeModal() }} />)
  }
  const nextLot = A.prizes.find(p => !p.win)

  return (
    <Screen title="Leilão">
      {L && P ? <>
        <div className="lot">
          <div className="row"><span className="grow o85">Ao vivo</span><span className={'timer' + (left <= 10 ? ' hot' : '')}>{left}s</span></div>
          <div className="big">{P.name}</div>
          {L.by ? <><div className="o85">Maior lance</div><div className="bid">{fmt(L.high)} · {nameOf(E, L.by)}</div></>
            : <><div className="o85">Lance inicial</div><div className="bid">{fmt(P.min)}</div></>}
        </div>
        <div className="card">
          <div className="mute mb">Seu saldo: <b className="ink">{fmt(bal(meId))}</b></div>
          {L.by === meId ? <p className="ok-text">Você está ganhando! Segura aí.</p>
            : !L.by ? <button className="btn w" disabled={P.min > bal(meId)} onClick={() => bid(meId, 0)}>Dar lance de {fmt(P.min)}</button>
              : <div className="grid g3">{[50, 100, 200].map(v => <button key={v} className="btn" disabled={L.high + v > bal(meId)} onClick={() => bid(meId, v)}>+{v}</button>)}</div>}
          {DEMO && <button className="btn ghost w mt" onClick={() => {
            const o = players.filter(p => p.id !== meId && p.id !== L.by && bal(p.id) >= (L.by ? L.high + 50 : P.min))
            if (!o.length) return toast('Ninguém tem saldo', 'Os outros não conseguem cobrir')
            bid(pick(o).id, pick([50, 100]))
          }}>Simular lance de outra pessoa</button>}
          <p className="mute sm">Lance nos últimos 10 segundos volta o cronômetro para 10s.</p>
        </div>
      </> : <div className="lot">
        {nextLot ? <><div className="o85">Cada pessoa começa com</div><div className="big">{fmt(A.start)}</div><div className="o85 mb">de mentirinha para disputar os prêmios</div>
          {isOwner ? <button className="btn w white" onClick={() => act(d => { if (!d.auc.live) d.auc.live = { pid: nextLot.id, high: 0, by: '', end: Date.now() + 30000 } })}>Iniciar lote: {nextLot.name}</button>
            : <p className="m0">Quem organizou inicia cada lote. Fique de olho no aviso!</p>}</>
          : <><div className="big">{A.prizes.length ? 'Leilão encerrado' : 'Nenhum prêmio ainda'}</div><div className="o85">{A.prizes.length ? 'Confira quem levou cada prêmio.' : 'Adicione os prêmios abaixo.'}</div></>}
      </div>}

      <button className="card reward w left" disabled={used >= REWARD_MAX} onClick={reward}>
        <span className="ic" style={{ background: 'var(--gold)' }}><Icon n="play" /></span>
        <span className="grow"><b>Assista um anúncio e ganhe +{fmt(REWARD)}</b><span className="mute block">{used >= REWARD_MAX ? 'Você já usou todos de hoje' : `Restam ${REWARD_MAX - used} de ${REWARD_MAX}`}</span></span>
      </button>

      <div className="card"><h3>Prêmios</h3>
        <ul className="list">{A.prizes.map(p => <li key={p.id}><div className="grow"><b className="fw6">{p.name}</b>
          <div className="mute">{p.win ? `Arrematado por ${nameOf(E, p.win)} · ${fmt(p.price)}` : 'Lance mínimo ' + fmt(p.min)}</div></div>
          {p.win ? <Avatar id={p.win} /> : L?.pid === p.id ? <span className="pill no">Ao vivo</span>
            : isOwner && !L && <button className="btn ghost sm-btn" aria-label={'Remover ' + p.name} onClick={() => act(d => { d.auc.prizes = d.auc.prizes.filter(x => x.id !== p.id) })}>✕</button>}</li>)}</ul>
        {isOwner && !L && <AddPrize />}
      </div>
      <div className="card"><h3>Saldos</h3>
        <ul className="list">{[...players].sort((a, b) => bal(b.id) - bal(a.id)).map(p => <li key={p.id}><Avatar id={p.id} /><span className="grow">{p.name}</span><b className="num">{fmt(bal(p.id))}</b></li>)}</ul>
        {isOwner && <button className="btn ghost w mt" onClick={() => openModal(<Confirm text="Zerar o leilão?" sub="Saldos voltam ao início e os prêmios voltam para a fila." ok="Zerar" onOk={() => act(d => { d.auc.bal = {}; d.auc.live = null; d.auc.rewards = {}; d.auc.prizes.forEach(p => { delete p.win; delete p.price }) })} />)}>Zerar leilão</button>}
      </div>
    </Screen>
  )
}
function AddPrize() {
  const { act, E } = useApp()
  const [n, setN] = useState(''); const [m, setM] = useState(''); const [st, setSt] = useState(E.auc.start)
  return <>
    <div className="row mt"><input value={n} onChange={e => setN(e.target.value)} placeholder="Novo prêmio" aria-label="Novo prêmio" />
      <input type="number" inputMode="numeric" value={m} onChange={e => setM(e.target.value)} placeholder="Mín." style={{ maxWidth: 90 }} aria-label="Lance mínimo" />
      <button className="btn g" onClick={() => { if (!n.trim()) return; act(d => d.auc.prizes.push({ id: rid(), name: n.trim(), min: Math.max(50, +m || 100) })); setN(''); setM('') }}>+</button></div>
    <label htmlFor="st">Saldo inicial de cada pessoa</label>
    <div className="row"><input id="st" type="number" inputMode="numeric" value={st} onChange={e => setSt(e.target.value)} />
      <button className="btn ghost" onClick={() => act(d => { d.auc.start = Math.max(100, +st || 1500) })}>Salvar</button></div>
  </>
}

/* ================= Ranking ================= */
function Ranking() {
  const { E, act, isOwner, openModal } = useApp()
  const pts = E.game.points || {}
  const rows = E.people.filter(p => p.rsvp !== 'nao').map(p => ({ ...p, pts: pts[p.id] || 0, prizes: E.auc.prizes.filter(x => x.win === p.id).length })).sort((a, b) => b.pts - a.pts)
  const max = Math.max(1, ...rows.map(r => r.pts))
  return (
    <Screen title="Ranking da noite">
      {rows[0]?.pts > 0 && <div className="lot center"><div className="o85">Campeão até agora</div><div className="big">{rows[0].name}</div><div className="o85">{rows[0].pts} {rows[0].pts === 1 ? 'ponto' : 'pontos'}</div></div>}
      <div className="card"><ul className="list">{rows.map((r, i) => <li key={r.id}><span className="pos">{i + 1}º</span><Avatar id={r.id} />
        <div className="grow"><div className="row nowrap-row"><span className="grow">{r.name}</span><b className="num">{r.pts} pts</b></div>
          <div className="prog thin"><i style={{ width: `${r.pts / max * 100}%` }} /></div>
          {r.prizes > 0 && <div className="mute sm">{r.prizes} prêmio(s) no leilão</div>}</div></li>)}</ul></div>
      <p className="proto">Roleta e mímica: 1 ponto · Quiz: 1 por acerto · Bingo: 3 pontos</p>
      {isOwner && <button className="btn ghost w" onClick={() => openModal(<Confirm text="Zerar o ranking?" ok="Zerar" onOk={() => act(d => { d.game.points = {} })} />)}>Zerar ranking</button>}
    </Screen>
  )
}


/* ================= Prêmios do Ano (votação secreta) ================= */
export const PREMIOS = [
  ['atrasado', 'Mais atrasado do ano', 'Quem sempre chega depois de todo mundo'],
  ['audio', 'Rei ou rainha do áudio', 'Os áudios mais longos do grupo'],
  ['sumido', 'Mais sumido do ano', 'Quem menos apareceu nos encontros'],
  ['cozinheiro', 'Melhor cozinheiro(a)', 'A comida mais elogiada da família'],
  ['dorminhoco', 'Mais dorminhoco(a)', 'Dorme em qualquer lugar, a qualquer hora'],
  ['estressado', 'Mais estressado(a)', 'Fica nervoso por qualquer coisinha'],
  ['fofoqueiro', 'Fofoqueiro(a) oficial', 'Sabe de tudo antes de todo mundo'],
  ['look', 'Melhor look da noite', 'Quem mais caprichou na roupa do Natal', '2026-12-24T00:00:00-03:00'],
  ['desastrado', 'Mais desastrado(a)', 'Quem mais derruba, quebra ou tropeça'],
  ['conquista', 'Conquista do ano', 'A maior vitória de 2026'],
  ['repeteco', 'Rei ou rainha do repeteco', 'Quem mais repetiu o prato na ceia', '2026-12-24T00:00:00-03:00'],
  ['risada', 'Risada mais escandalosa', 'A gargalhada que todo mundo ouviu', '2026-12-24T00:00:00-03:00'],
  ['emocionado', 'Mais emocionado(a)', 'Quem chorou ou quase chorou na noite', '2026-12-24T00:00:00-03:00'],
  ['selfie', 'Rei ou rainha da selfie', 'Quem mais tirou foto na noite', '2026-12-24T00:00:00-03:00'],
  ['competitivo', 'Mais competitivo(a)', 'Levou as brincadeiras a sério demais', '2026-12-24T00:00:00-03:00']
]
function VotePick({ cat, title, current, onPick }) {
  const { E, closeModal } = useApp()
  return <><h3>{title}</h3><p className="mute">Seu voto é secreto. Toque em um nome.</p>
    <div className="chips mt">{E.people.map(p => (
      <button key={p.id} className={'chip' + (current === p.id ? ' on' : '')} onClick={() => { onPick(cat, p.id); closeModal() }}>{p.name}</button>))}</div>
    <button className="btn ghost w mt" onClick={closeModal}>Fechar</button></>
}
function Parcial({ data }) {
  const { E, closeModal } = useApp()
  return <><h3>Parcial (só você vê)</h3>
    {PREMIOS.map(([c, t]) => {
      const r = Object.entries(data.results?.[c] || {}).sort((a, b) => b[1] - a[1])
      return <div key={c} className="mt"><b>{t}</b><div className="mute sm">{r.length ? r.map(([pid, n]) => `${nameOf(E, pid)} (${n})`).join(' · ') : 'Sem votos ainda'}</div></div>
    })}
    <button className="btn w mt" onClick={closeModal}>Fechar</button></>
}
function Premios() {
  const { E, meId, act, isOwner, openModal, toast } = useApp()
  const aw = E.awards || {}
  const shown = aw.shown || []
  const [v, setV] = useState({ mine: {}, voters: 0, results: {} })
  const load = () => backend.votes ? backend.votes(E.code, false, meId).then(setV).catch(() => {}) : null
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t) }, [E.code, shown.length, aw.open, meId])
  const vote = async (cat, target) => {
    setV(x => ({ ...x, mine: { ...x.mine, [cat]: target } }))
    try { await backend.vote(E.code, cat, target, meId); toast('Voto registrado', 'Ninguém vai saber em quem você votou') }
    catch (e) { toast('Ops', e.message === 'locked' ? 'Essa categoria só abre no dia 24/12.' : e.message === 'closed' ? 'A votação está encerrada.' : e.message === 'claim' ? 'Escolha seu nome no início do app antes de votar.' : 'Não salvou. Confira a internet.'); load() }
  }
  const done = PREMIOS.filter(([c]) => v.mine[c]).length
  const next = PREMIOS.find(([c]) => !shown.includes(c))
  return (
    <Screen title="Prêmios do Ano" sub="Votação secreta · Natal 2026">
      <div className="lot center"><div className="o85">Votação secreta</div><div className="big">{done}/{PREMIOS.length}</div>
        <div className="o85">{done === PREMIOS.length ? 'Você votou em todas! Os vencedores saem na noite de Natal.' : 'categorias votadas por você'}</div></div>
      <p className="proto">Ninguém vê em quem você votou, nem quem organiza. Dá pra trocar o voto até a revelação. {v.voters > 0 && `${v.voters} ${v.voters === 1 ? 'pessoa já votou' : 'pessoas já votaram'}.`}</p>
      {!meId && <div className="card"><b>Escolha seu nome primeiro</b><p className="mute sm">Volte ao início e toque em "Quem é você?" para poder votar.</p></div>}
      {!aw.open && !shown.length && <div className="card"><b>A votação ainda não abriu</b></div>}
      {PREMIOS.map(([c, t, d, opens], i) => {
        const rev = shown.includes(c)
        const locked = opens && Date.now() < Date.parse(opens)
        const r = Object.entries(v.results?.[c] || {}).sort((a, b) => b[1] - a[1])
        const top = r[0]?.[1] || 0, winners = r.filter(x => x[1] === top && top > 0)
        return <div key={c} className="card">
          <div className="row nowrap-row"><span className="pos">{i + 1}</span><div className="grow"><b>{t}</b><div className="mute sm">{d}</div></div></div>
          {rev ? <div className="mt">
            <div className="center"><span style={{ display: 'inline-block', width: 26, height: 26, color: 'var(--gold)' }}><Icon n="trophy" /></span>
              <div className="mute sm">{winners.length > 1 ? 'Empate!' : 'Vencedor(a)'}</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{winners.length ? winners.map(w => nameOf(E, w[0])).join(' e ') : 'Sem votos'}</div>
              {top > 0 && <div className="mute sm">{top} {top === 1 ? 'voto' : 'votos'}</div>}</div>
            {r.slice(winners.length, winners.length + 2).map(([pid, n]) => <div key={pid} className="mute sm center">{nameOf(E, pid)} · {n}</div>)}
          </div> : locked ? <div className="mute sm center mt">🔒 Votação abre no dia 24/12, na noite de Natal</div> : meId && aw.open && <button className={'btn w mt' + (v.mine[c] ? ' ghost' : '')} onClick={() => openModal(<VotePick cat={c} title={t} current={v.mine[c]} onPick={vote} />)}>
            {v.mine[c] ? `Seu voto: ${nameOf(E, v.mine[c])} · trocar` : 'Votar'}</button>}
        </div>
      })}
      {isOwner && <div className="card"><h3>Organização</h3>
        <button className="btn w" onClick={() => act(d => { d.awards = { ...(d.awards || {}), open: !(d.awards || {}).open } })}>{aw.open ? 'Encerrar votação' : 'Abrir votação'}</button>
        {next && <button className="btn w mt" onClick={() => act(d => { const a = d.awards || {}; d.awards = { ...a, shown: [...(a.shown || []), next[0]] } })}>Revelar: {next[1]}</button>}
        <button className="btn ghost w mt" onClick={() => backend.votes(E.code, true, meId).then(x => openModal(<Parcial data={x} />)).catch(() => toast('Ops', 'Não carregou'))}>Ver parcial (só você)</button>
        {shown.length > 0 && <button className="btn ghost w mt" onClick={() => openModal(<Confirm text="Esconder os resultados?" sub="Os votos continuam salvos." ok="Esconder" onOk={() => act(d => { d.awards = { ...(d.awards || {}), shown: [] } })} />)}>Esconder resultados</button>}
      </div>}
    </Screen>
  )
}

/* ================= Ceia (presença, pratos, programação, vaquinha) ================= */
function Ceia() {
  const { ceiaTab, setCeiaTab } = useApp()
  const T = [['pratos', 'Cardápio'], ['presenca', 'Presença'], ['programa', 'Horários'], ['vaquinha', 'Vaquinha']]
  const C = { pratos: Pratos, presenca: Presenca, programa: Programa, vaquinha: Vaquinha }[ceiaTab] || Pratos
  return <>
    <Header title="Ceia" />
    <main className="main">
      <div className="seg2 four">{T.map(([k, l]) => <button key={k} className={ceiaTab === k ? 'on' : ''} onClick={() => setCeiaTab(k)}>{l}</button>)}</div>
      <EmbedCtx.Provider value={true}><C /></EmbedCtx.Provider>
    </main>
  </>
}

/* ================= Diversão ================= */
function Diversao() {
  const { E, go } = useApp()
  const lead = Object.entries(E.game.points || {}).sort((a, b) => b[1] - a[1])[0]
  const C = [
    ['leilao', 'Leilão', E.auc.live ? 'Ao vivo agora!' : `${fmt(E.auc.start)} de mentirinha pra cada um`, 'hammer', 'var(--red)', !!E.auc.live],
    ['bingo', 'Bingo', E.bingo.drawn.length ? `${E.bingo.drawn.length} bolas sorteadas` : 'Cartela pronta no seu celular', 'grid', '#c4632c'],
    ['jogos', 'Brincadeiras', 'Roleta do desafio, mímica e quiz', 'game', '#6b3fa0'],
    ['playlist', RV ? 'Playlist da virada' : 'Playlist de Natal', E.playlist ? 'Toque para abrir e tocar' : 'Músicas para a noite toda', 'play', '#2f7d5b'],
    ['premios', 'Prêmios do Ano', (E.awards || {}).shown?.length ? 'Resultados saindo!' : 'Votação secreta: vote agora', 'trophy', '#8a1426'],
    ['ranking', 'Ranking', lead ? `${nameOf(E, lead[0])} lidera com ${lead[1]} pts` : 'Ninguém pontuou ainda', 'trophy', 'var(--gold)']
  ]
  return <Screen title="Diversão" sub={RV ? 'Para a noite da virada' : 'Para a noite de Natal'}>
    <div className="fun">{C.map(([v, t, d, ic, col, live]) => (
      <button key={v} className={'fun-card' + (live ? ' live' : '')} onClick={() => v === 'playlist' ? window.open(E.playlist || (RV ? 'https://open.spotify.com/search/reveillon' : 'https://open.spotify.com/search/natal'), '_blank') : go(v)}>
        <span className="ic lg" style={{ background: col }}><Icon n={ic} /></span>
        <b>{t}</b><span className="sm">{d}</span>
      </button>))}
    </div>
  </Screen>
}

/* ================= Fotos ================= */
async function compress(file) {
  const bmp = await createImageBitmap(file)
  let max = 1400, q = 0.8, out = ''
  for (let i = 0; i < 4; i++) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    out = c.toDataURL('image/jpeg', q)
    if (out.length < 1_200_000) break
    max -= 250; q -= 0.1
  }
  return out
}

async function exportZip(E, list) {
  const files = {}
  const safe = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  for (const [k, p] of list.entries()) {
    const r = await fetch(backend.photoUrl(p.id)); if (!r.ok) continue
    const buf = new Uint8Array(await r.arrayBuffer())
    files[`natal-2026/${String(k + 1).padStart(3, '0')}-${safe(nameOf(E, p.by_pid)) || 'foto'}.jpg`] = [buf, { level: 0 }]
  }
  for (const a of ALBUM_2025) {
    const r = await fetch(foto(a.f)); if (r.ok) files[`natal-2025/${a.f}.jpg`] = [new Uint8Array(await r.arrayBuffer()), { level: 0 }]
  }
  const blob = new Blob([zipSync(files)], { type: 'application/zip' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = 'fotos-natal-em-familia.zip'; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return Object.keys(files).length
}

function Fotos() {
  const { E, meId, uid, isOwner, act, toast } = useApp()
  const [tab, setTab] = useState(E.home && !RV ? '2025' : '2026')
  const [list, setList] = useState([])
  const [busy, setBusy] = useState(0)
  const [open, setOpen] = useState(-1)
  const [tv, setTv] = useState(false)
  const [exporting, setExporting] = useState(false)
  const fileRef = useRef(null)
  useEffect(() => { backend.listPhotos?.(E.code).then(setList).catch(() => {}) }, [E.photosRev, E.code])
  const items = tab === '2025'
    ? ALBUM_2025.map(a => ({ key: a.f, src: foto(a.f), thumb: foto(a.f, true), caption: a.c }))
    : list.map(p => ({ key: p.id, id: p.id, src: backend.photoUrl(p.id), thumb: backend.photoUrl(p.id), caption: p.caption, by: p.by_pid }))
  const upload = async e => {
    const files = [...(e.target.files || [])].slice(0, 10); e.target.value = ''
    if (!files.length) return
    setBusy(files.length)
    let ok = 0
    for (const f of files) {
      try { await backend.uploadPhoto(E.code, await compress(f), '', meId); ok++ } catch (err) { console.error(err) }
      setBusy(b => b - 1)
    }
    if (ok) { await act(d => { d.photosRev = (d.photosRev || 0) + 1 }); toast('Foto no mural!', ok > 1 ? `${ok} fotos enviadas` : 'Todo mundo já pode ver') }
    else toast('Não deu para enviar', 'Tente uma foto menor')
  }
  const del = async it => {
    await backend.deletePhoto(E.code, it.id); setOpen(-1)
    await act(d => { d.photosRev = (d.photosRev || 0) + 1 })
  }
  const cur = items[open]
  const allTv = [...list.map(p => ({ key: p.id, src: backend.photoUrl(p.id), caption: p.by_pid ? 'Foto de ' + nameOf(E, p.by_pid) : '' })).reverse()]
  return <Screen title="Mural de fotos">
    <div className="row mb">
      <button className="btn ghost grow" onClick={() => setTv(true)}><Icon n="play" />Modo TV</button>
      {isOwner && <button className="btn ghost grow" disabled={exporting} onClick={async () => {
        setExporting(true)
        try { const n = await exportZip(E, list); toast('Fotos exportadas', `${n} fotos no arquivo .zip`) } catch (e) { console.error(e); toast('Não deu para exportar', 'Tente de novo no computador') }
        setExporting(false)
      }}>{exporting ? 'Preparando…' : 'Baixar todas'}</button>}
    </div>
    {tv && <ModoTV items={allTv} title={E.name} date={E.date} sched={E.sched} playlist={E.playlist} onClose={() => setTv(false)} />}
    {E.home && !RV && <div className="seg2"><button className={tab === '2025' ? 'on' : ''} onClick={() => setTab('2025')}>Natal 2025</button><button className={tab === '2026' ? 'on' : ''} onClick={() => setTab('2026')}>Natal 2026</button></div>}
    {tab === '2026' && <div className="card upload">
      <div className="grow"><b>Mande as fotos da noite</b><span className="block sm mute">Elas aparecem para toda a família</span></div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={upload} />
      <button className="btn" disabled={busy > 0} onClick={() => fileRef.current?.click()}><Icon n="camera" />{busy > 0 ? `Enviando ${busy}…` : 'Enviar'}</button>
    </div>}
    {items.length === 0 ? <div className="empty"><Icon n="photo" /><p>{RV ? 'Ainda não tem fotos da virada.' : 'Ainda não tem fotos deste Natal.'}<br />Seja o primeiro a mandar!</p></div>
      : <div className="masonry">{items.map((it, i) => (
        <button key={it.key} className="ph" onClick={() => setOpen(i)} aria-label={it.caption || 'Foto'}>
          <img src={it.thumb} alt={it.caption || ''} loading="lazy" />
          {it.by && <span className="ph-by">{nameOf(E, it.by)}</span>}
        </button>))}</div>}
    {cur && <div className="lightbox" onClick={e => e.target === e.currentTarget && setOpen(-1)}>
      <button className="lb-x" onClick={() => setOpen(-1)} aria-label="Fechar">✕</button>
      <img src={cur.src} alt={cur.caption || ''} />
      <div className="lb-bar">
        <button className="lb-nav" disabled={open === 0} onClick={() => setOpen(open - 1)} aria-label="Anterior"><Icon n="back" /></button>
        <span className="grow center">{cur.caption || (cur.by ? 'Foto de ' + nameOf(E, cur.by) : '')}<small className="block">{open + 1} de {items.length}</small></span>
        {cur.id && (isOwner || cur.by === meId) && <button className="lb-nav" onClick={() => del(cur)} aria-label="Apagar foto"><Icon n="trash" /></button>}
        <button className="lb-nav" disabled={open === items.length - 1} onClick={() => setOpen(open + 1)} aria-label="Próxima"><Icon n="chev" /></button>
      </div>
    </div>}
  </Screen>
}

/* ================= Administrador ================= */
function Admin() {
  const { E, act, isOwner, toast, go, openModal } = useApp()
  const [pin, setPin] = useState('')
  const [f, setF] = useState({ name: E.name, date: E.date, place: E.place })
  const [novo, setNovo] = useState('')
  const [edit, setEdit] = useState(null)
  const [pl, setPl] = useState(E.playlist || '')
  if (!isOwner) return <Screen title="Administrador">
    <div className="card">
      <h3 className="card-t">Entrar como administrador</h3>
      <p className="mute m0">Use o PIN que {adminName(E)} definiu no painel.</p>
      <input className="mt" type="password" inputMode="numeric" maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN" aria-label="PIN" />
      <button className="btn w mt" disabled={pin.length < 4} onClick={async () => {
        try { await backend.adminPin(E.code, pin, 'claim'); toast('Pronto!', 'Você agora é o administrador') } catch { toast('PIN errado', 'Confira com quem organiza') }
      }}>Entrar</button>
    </div>
  </Screen>
  const claimed = E.claims || {}
  return <Screen title="Administrador" sub="Só você vê esta tela">
    <div className="card">
      <h3 className="card-t">Amigo secreto</h3>
      <p className="mute m0">{E.secret.drawn ? 'O sorteio já foi feito.' : 'Ainda não sorteado. Faça o sorteio quando todo mundo estiver na lista.'}</p>
      <button className="btn w mt" onClick={() => go('amigo')}>{E.secret.drawn ? 'Ver amigo secreto' : 'Ir para o sorteio'}</button>
    </div>
    <div className="card">
      <h3 className="card-t">Pessoas · {E.people.length}</h3>
      <ul className="list">{E.people.map(p => <li key={p.id}>
        <Avatar id={p.id} />
        {edit?.id === p.id
          ? <><input value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} aria-label="Nome" />
            <button className="btn sm-btn" onClick={() => { const n = edit.name.trim(); if (n) act(d => { const x = d.people.find(y => y.id === p.id); if (x) x.name = n }); setEdit(null) }}>Salvar</button></>
          : <><span className="grow">{p.name}<span className="block sm mute">{claimed[p.id] ? 'Já entrou' : 'Ainda não entrou'}</span></span>
            <button className="btn ghost sm-btn" onClick={() => setEdit({ id: p.id, name: p.name })}>Editar</button>
            <button className="btn ghost sm-btn" aria-label={'Remover ' + p.name} onClick={() => openModal(<Confirm text={`Remover ${p.name}?`} sub="A pessoa sai da lista, dos pratos e da vaquinha." ok="Remover" onOk={() => act(d => {
              d.people = d.people.filter(x => x.id !== p.id); d.dishes.forEach(x => { if (x.who === p.id) x.who = '' })
              delete d.pay.paid[p.id]; if (d.claims) delete d.claims[p.id]
            })} />)}><Icon n="trash" /></button></>}
      </li>)}</ul>
      <div className="row mt"><input value={novo} onChange={e => setNovo(e.target.value)} placeholder="Adicionar pessoa" aria-label="Adicionar pessoa" />
        <button className="btn" onClick={() => { const n = novo.trim(); if (!n) return; act(d => d.people.push({ id: 'p' + rid(), name: n, rsvp: 'sim', guests: 0, diet: [], group: 'Adultos' })); setNovo('') }}><Icon n="plus" /></button></div>
    </div>
    <div className="card">
      <h3 className="card-t">Evento</h3>
      <label htmlFor="an">Nome</label><input id="an" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <label htmlFor="ad">Data e hora da ceia</label><input id="ad" type="datetime-local" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
      <label htmlFor="ap">Local</label><input id="ap" value={f.place} onChange={e => setF({ ...f, place: e.target.value })} />
      <button className="btn w mt" onClick={() => { act(d => { d.name = f.name.trim() || d.name; d.date = f.date || d.date; d.place = f.place.trim() || d.place }); toast('Salvo', 'Todo mundo já vê a mudança') }}>Salvar</button>
    </div>
    <div className="card">
      <h3 className="card-t">{RV ? 'Playlist da virada' : 'Playlist de Natal'}</h3>
      <p className="mute m0">Cole o link da playlist (Spotify, YouTube ou Deezer). Ela aparece no Modo TV e em Diversão.</p>
      <div className="row mt"><input value={pl} onChange={e => setPl(e.target.value)} placeholder="https://open.spotify.com/playlist/…" aria-label="Link da playlist" />
        <button className="btn" onClick={() => { const v = pl.trim(); if (v && !/^https:\/\//.test(v)) return toast('Link inválido', 'Cole o link completo, começando com https://'); act(d => { d.playlist = v }); toast('Playlist salva', 'Já aparece no Modo TV') }}>Salvar</button></div>
    </div>
    {!DEMO && <div className="card">
      <h3 className="card-t">PIN do administrador</h3>
      <p className="mute m0">Com ele você vira administrador em outro celular (em "Sou o administrador"). Não compartilhe.</p>
      <div className="row mt"><input type="password" inputMode="numeric" maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} placeholder="4 a 8 números" aria-label="Novo PIN" />
        <button className="btn" disabled={pin.length < 4} onClick={async () => { try { await backend.adminPin(E.code, pin, 'set'); act(d => { d.adminPin = true }); setPin(''); toast('PIN salvo', 'Guarde bem') } catch { toast('Não salvou', 'Tente de novo') } }}>Salvar</button></div>
      {E.adminPin && <p className="ok-text sm">PIN já definido</p>}
    </div>}
  </Screen>
}

/* ================= Notificações ================= */
function Avisos() {
  const { notif, setNotif, toast } = useApp()
  const N = [['countdown', 'Contagem regressiva', 'Avisos em 7 dias, 1 dia e 1 hora'], ['secret', 'Amigo secreto', 'Quando o sorteio sair'], ['dishes', 'Pratos', 'Lembrete do que você vai levar'],
    ['pay', 'Vaquinha', 'Lembrete se o Pix estiver pendente'], ['auction', 'Leilão', 'Quando um lote começar e terminar'], ['bingo', 'Bingo', 'Quando alguém gritar BINGO']]
  const n = { ...DEFAULT_NOTIF, ...notif }
  return (
    <Screen title="Notificações">
      <div className="card"><ul className="list">{N.map(([k, t, d]) => <li key={k}><div className="grow"><b className="fw6">{t}</b><div className="mute">{d}</div></div>
        <button className={'tg' + (n[k] ? ' on' : '')} role="switch" aria-checked={!!n[k]} aria-label={t} onClick={() => setNotif({ ...n, [k]: !n[k] })} /></li>)}</ul></div>
      <button className="btn w" onClick={async () => { const ok = await askPermission(); notifyNow('Teste do Natal Vision', 'As notificações estão funcionando!'); toast(ok ? 'Notificações ligadas' : 'Permissão negada', ok ? 'Você vai receber os lembretes' : 'Ative nas configurações do celular') }}>Ativar e testar</button>
    </Screen>
  )
}

export const VIEWS = { amigo: Amigo, ceia: Ceia, diversao: Diversao, fotos: Fotos, admin: Admin, jogos: Jogos, bingo: Bingo, leilao: Leilao, ranking: Ranking, avisos: Avisos, premios: Premios }
