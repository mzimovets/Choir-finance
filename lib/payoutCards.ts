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

function memberKey(member: Member) {
  const [lastName, firstName, legacyPatronymic] = member.name.trim().split(/\s+/)
  const patronymic = (member.patronymic?.trim() || legacyPatronymic)?.[0] ?? ''
  return firstName
    ? `${lastName} ${firstName} ${patronymic}`.normalize('NFC').toLocaleLowerCase('ru-RU')
    : member._id
}

export function getPayoutCards(rows: PayoutRow[], mergeChoirs: boolean): PayoutCard[] {
  const groups = new Map<string, PayoutRow[]>()
  for (const row of rows) {
    const key = mergeChoirs ? memberKey(row.member) : row.member._id
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }

  const cards: PayoutCard[] = []
  for (const group of groups.values()) {
    const listed = group.filter(row => row.listed)
    if (listed.length === 0) continue
    // У каждого хора свои ID. Не объединяем тёзок, если внутри хора есть дубликаты ФИО.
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
