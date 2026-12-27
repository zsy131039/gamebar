import type { Account, Look } from '../../shared/src/protocol.ts'
export type Item = Account['shop'][number]
export const human = (model: string) => model === 'F38' || model === 'M39'
export const wardrobeURL = import.meta.env.BASE_URL + 'wardrobe/'

export function tryOn(look: Look, item: Item, model: string): Look {
  const wear = { ...look.wear }
  if (item.kind === 'model') return { ...look, model: item.value }
  if (item.kind === 'skin') return { ...look, color: item.value }
  if (item.kind === 'suit') {
    delete wear.top
    delete wear.pants
  }
  if (item.kind === 'top' || item.kind === 'pants') delete wear.suit
  if (item.kind === 'hat' && wear.audio !== '26') delete wear.audio
  if (item.kind === 'audio' && item.value !== '26') delete wear.hat
  wear[item.kind] = item.value
  return { model, color: look.color, wear }
}
