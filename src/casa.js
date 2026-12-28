// "Modo casa": um link só para o Natal de uma família.
// Ativa quando VITE_HOME_CODE está definido no build (ver .env.production).
// Quem abrir o link pela PRIMEIRA vez cria o evento e vira quem organiza.
import { person, newEvent } from './lib'

// Réveillon: mesmo app, outro endereço (anonovo...). Teste local: ?rv
export const RV = typeof location !== 'undefined' && (/^anonovo/.test(location.hostname) || (import.meta.env.DEV && /[?&]rv\b/.test(location.search)))
export const FESTA = RV ? 'Réveillon' : 'Natal'
if (RV && typeof document !== 'undefined') { document.documentElement.classList.add('rv'); document.title = 'Réveillon em Família' }
export const HOME_CODE = RV ? 'REVEILLON27' : (import.meta.env.VITE_HOME_CODE || '')
export const HOME = !!HOME_CODE

export const CASA = RV ? {
  nome: 'Réveillon em Família',
  data: '2026-12-31T21:00',
  local: 'Casa da Erica · Rua Castro Alves, 417 · Aclimação',
  pessoas: ['Paula', 'Gabriel', 'Felipe', 'Thalita', 'Carol', 'Lara', 'Raimundo', 'Eduarda', 'Edmilson', 'Édson', 'Pietra', 'Erica', 'Elsa', 'Pedro', 'Juliana']
} : {
  nome: 'Natal em Família',
  data: '2026-12-24T20:00',
  local: 'Nossa casa',
  pessoas: ['Paula', 'Édson', 'Nathalia', 'Juliana', 'Thalita', 'Erica', 'Edmilson', 'Felipe', 'Gabriel', 'Eduarda']
}

export function homeEvent(ownerUid) {
  const ev = newEvent({ code: HOME_CODE, name: CASA.nome, date: CASA.data, place: CASA.local, owner: ownerUid, ownerName: '' })
  ev.people = CASA.pessoas.map((n, i) => person('p' + (i + 1), n))
  ev.pay.paid = {}
  ev.pay.value = 100
  ev.menu = defaultMenu()
  ev.claims = {}
  ev.home = true
  if (RV) {
    ev.pay.value = 0
    ev.rv = true
    ev.sched = [['21:00', 'Chegada e aperitivos'], ['22:00', 'Ceia'], ['23:30', 'Foto da família'], ['23:55', 'Contagem regressiva'], ['00:00', 'Feliz 2027! Brinde e fogos']].map(([t, title], i) => ({ id: 'r' + i, t, title }))
  }
  return ev
}

// Álbum do Natal passado (arquivos em public/fotos)
export const ALBUM_2025 = [
  { f: 'familia', c: 'A família reunida' },
  { f: 'mesa-arvore', c: 'A mesa pronta' },
  { f: 'frutas', c: 'Mesa de frutas' },
  { f: 'ceia', c: 'A ceia' },
  { f: 'mesa-posta', c: 'Cada lugar arrumado' },
  { f: 'frutas-familia', c: 'Bastidores' },
  { f: 'mesa-story', c: 'Juro que tentei, dentro das minhas limitações ❤️' }
]
export const foto = (f, p) => `${import.meta.env.BASE_URL}fotos/${f}${p ? '-p' : ''}.jpg`

// Cardápio tradicional para votação
export const MENU = {
  Entrada: ['Tábua de frios', 'Salgadinhos', 'Pão de alho', 'Bolinho de bacalhau'],
  'Prato principal': ['Peru assado', 'Chester', 'Tender', 'Pernil assado', 'Bacalhoada', 'Lombo assado', 'Frango assado'],
  Acompanhamento: ['Arroz à grega', 'Farofa', 'Salpicão', 'Maionese', 'Batata assada', 'Lentilha', 'Salada verde', 'Feijão tropeiro'],
  Sobremesa: ['Pavê', 'Panetone', 'Rabanada', 'Pudim', 'Mousse de maracujá', 'Torta de limão', 'Salada de frutas'],
  Bebida: ['Refrigerante', 'Suco', 'Cerveja', 'Vinho', 'Espumante', 'Água']
}
export const MENU_RV = {
  Entrada: ['Tábua de frios', 'Torradinha com patê', 'Amendoim e castanhas', 'Salgadinhos'],
  'Prato principal': ['Lombo assado', 'Pernil assado', 'Bacalhoada', 'Tender'],
  Acompanhamento: ['Arroz branco', 'Arroz à grega', 'Farofa', 'Lentilha', 'Maionese', 'Salpicão', 'Salada verde'],
  Sobremesa: ['Pavê', 'Pudim', 'Salada de frutas', 'Mousse de maracujá', 'Torta de limão'],
  Bebida: ['Espumante', 'Refrigerante', 'Suco', 'Cerveja', 'Vinho', 'Água']
}
export const defaultMenu = () => Object.entries(RV ? MENU_RV : MENU).flatMap(([cat, list]) => list.map((name, i) => ({ id: 'm' + cat.slice(0, 2).toLowerCase() + i, cat, name, votes: [] })))
