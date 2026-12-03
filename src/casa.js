// "Modo casa": um link só para o Natal de uma família.
// Ativa quando VITE_HOME_CODE está definido no build (ver .env.production).
// Quem abrir o link pela PRIMEIRA vez cria o evento e vira quem organiza.
import { person, newEvent } from './lib'

export const HOME_CODE = import.meta.env.VITE_HOME_CODE || ''
export const HOME = !!HOME_CODE

export const CASA = {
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
export const defaultMenu = () => Object.entries(MENU).flatMap(([cat, list]) => list.map((name, i) => ({ id: 'm' + cat.slice(0, 2).toLowerCase() + i, cat, name, votes: [] })))
