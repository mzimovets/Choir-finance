import { NextRequest } from 'next/server'
import { getSession } from '@/lib/auth'
import { db, dbFindOne } from '@/lib/db'
import { getStatementRows } from '@/lib/monthlyStatement'
import { getPayoutCards } from '@/lib/payoutCards'
import { createPayoutCardsPdf } from '@/lib/payoutCardsPdf'
import { findEvents, findMembers } from '@/lib/secureStore'
import { getSettings } from '@/lib/settings'
import type { ChoirType, User } from '@/lib/types'

async function loadChoirRows(choirType: ChoirType, month: string) {
  const [events, members, settings] = await Promise.all([
    findEvents({ choirType, date: { $regex: new RegExp(`^${month}`) } }),
    findMembers({ choirType, isActive: true }),
    getSettings(choirType),
  ])
  return getStatementRows(events, members).map(row => ({
    ...row,
    listed: events.length > 0 && (!settings.hideZeroMembers || row.amount !== 0),
  }))
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session || (session.choirType !== 'weekday' && session.choirType !== 'festive')) {
    return Response.json({ error: 'Войдите в аккаунт, чтобы скачать карточки.' }, { status: 401 })
  }
  const user = await dbFindOne<User>(db.users, { _id: session.userId })
  if (!user) return Response.json({ error: 'Пользователь не найден.' }, { status: 401 })

  const month = req.nextUrl.searchParams.get('month')
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return Response.json({ error: 'Укажите корректный месяц.' }, { status: 400 })
  }

  const mergeChoirs = req.nextUrl.searchParams.get('merge') === '1'
  const choirs: ChoirType[] = mergeChoirs ? ['weekday', 'festive'] : [session.choirType]
  const statements = await Promise.all(choirs.map(choir => loadChoirRows(choir, month)))
  const cards = getPayoutCards(statements.flat(), mergeChoirs)
  if (cards.length === 0) {
    return Response.json({ error: 'За выбранный месяц нет данных для карточек.' }, { status: 404 })
  }

  const pdf = await createPayoutCardsPdf(cards, month, mergeChoirs)
  const choirLabel = mergeChoirs ? 'оба_хора' : session.choirType === 'weekday' ? 'будний_хор' : 'праздничный_хор'
  const filename = `Карточки_выплат_${choirLabel}_${month}.pdf`
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'private, no-store',
    },
  })
}
