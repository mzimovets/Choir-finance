import { attendancesOf, sumAttendances } from './types'
import type { ChoirEvent, Member } from './types'

export function getStatementRows(events: ChoirEvent[], members: Member[]) {
  return members.map(member => ({
    member,
    amount: events.reduce((total, event) => total + sumAttendances(attendancesOf(event, member._id)), 0),
  }))
}
