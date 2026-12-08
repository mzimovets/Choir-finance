import { shortName } from './nameFormat'
import type { ChoirType, Member } from './types'

interface PayoutRow {
  member: Member
  amount: number
  listed: boolean
}

export interface PayoutCard {
  name: string
  amounts: Partial<Record<ChoirType, number>>
}

function memberIdentity(member: Member) {
  const [lastName, firstName = '', legacyPatronymic] = member.name.trim().split(/\s+/)
  const normalize = (value: string) => value.normalize('NFC').toLocaleLowerCase('ru-RU')
  const name = normalize(firstName).replace(/^(\p{L})\.$/u, '$1')
  const initial = name[0] ?? ''
  const patronymic = normalize((member.patronymic?.trim() || legacyPatronymic)?.[0] ?? '')
  const key = name ? `${normalize(lastName)} ${initial} ${patronymic}` : member._id
  return { key, name, initial }
}

function groupByMember(rows: PayoutRow[]): PayoutRow[][] {
  const candidates = new Map<string, { initial: string; byFirstName: Map<string, PayoutRow[]> }>()
  for (const row of rows) {
    const { key, name, initial } = memberIdentity(row.member)
    let candidate = candidates.get(key)
    if (!candidate) {
      candidate = { initial, byFirstName: new Map() }
      candidates.set(key, candidate)
    }
    const group = candidate.byFirstName.get(name)
    if (group) group.push(row)
    else candidate.byFirstName.set(name, [row])
  }

  const groups: PayoutRow[][] = []
  for (const { initial, byFirstName } of candidates.values()) {
    const abbreviated = byFirstName.get(initial)
    if (byFirstName.size === 2 && abbreviated?.length === 1) {
      const full = [...byFirstName.entries()].find(([name]) => name !== initial)?.[1]
      // Инициал можно сопоставить с полным именем, если в обоих хорах вместе только два кандидата.
      if (full?.length === 1 && full[0].member.choirType !== abbreviated[0].member.choirType) {
        groups.push([full[0], abbreviated[0]])
        continue
      }
    }
    for (const [name, group] of byFirstName) {
      // Нулевые дубли полного имени не мешают объединить две выплаты.
      groups.push(name !== initial && group.length > 2 ? group.filter(row => row.amount !== 0) : group)
    }
  }
  return groups
}

export function getPayoutCards(rows: PayoutRow[], mergeChoirs: boolean): PayoutCard[] {
  const groups = mergeChoirs ? groupByMember(rows) : rows.map(row => [row])
  const cards: PayoutCard[] = []
  for (const group of groups) {
    const listed = group.filter(row => row.listed)
    if (listed.length === 0) continue
    // У каждого хора свои ID. Объединяем только одну запись от каждого хора.
    const [first, second] = group
    if (group.length === 2 && first.member.choirType !== second.member.choirType) {
      const { member } = listed[0]
      cards.push({
        name: shortName(member.name, member.patronymic),
        amounts: { [first.member.choirType]: first.amount, [second.member.choirType]: second.amount },
      })
    } else {
      for (const { member, amount } of listed) {
        cards.push({ name: shortName(member.name, member.patronymic), amounts: { [member.choirType]: amount } })
      }
    }
  }

  const printableCards = mergeChoirs
    ? cards.filter(({ amounts }) => (amounts.weekday ?? 0) !== 0 || (amounts.festive ?? 0) !== 0)
    : cards
  return printableCards.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}
