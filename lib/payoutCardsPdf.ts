import path from 'node:path'
import PDFDocument from 'pdfkit'
import type { PayoutCard } from './payoutCards'

const mm = (value: number) => value * 72 / 25.4
const COLUMNS = 2
const ROWS = 5
const MARGIN = mm(7)
const GUTTER = mm(3)
const FACE_WIDTH = mm(70)
const TEXT_INSET = mm(3)
const amountFormat = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 3,
})
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' })

function drawCard(
  doc: PDFKit.PDFDocument,
  card: PayoutCard,
  monthLabel: string,
  mergeChoirs: boolean,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const leftFold = x + (width - FACE_WIDTH) / 2
  const rightFold = leftFold + FACE_WIDTH
  const left = leftFold + TEXT_INSET
  const right = rightFold - TEXT_INSET

  doc.lineWidth(0.65).strokeColor('#282828').rect(x, y, width, height).stroke()
  doc.save().lineWidth(0.55).strokeColor('#707070').dash(3, { space: 2 })
    .moveTo(leftFold, y).lineTo(leftFold, y + height)
    .moveTo(rightFold, y).lineTo(rightFold, y + height).stroke().restore()

  doc.fillColor('#161616').fontSize(11)
  const heading = `${card.name} · ${monthLabel}`
  const separateDate = doc.widthOfString(heading) > right - left
  const { weekday = 0, festive = 0 } = card.amounts
  const showBreakdown = mergeChoirs && weekday !== 0 && festive !== 0
  const contentHeight = (showBreakdown ? 69 : 40) + (separateDate ? 12 : 0)
  const top = y + (height - contentHeight) / 2
  const title = separateDate ? card.name : heading
  doc.fontSize(Math.min(11, 11 * (right - left) / doc.widthOfString(title)))
    .text(title, left, top, { lineBreak: false })
  if (separateDate) {
    doc.fontSize(9).fillColor('#555555').text(monthLabel, left, top + 13, { lineBreak: false })
  }
  const amountsTop = top + (separateDate ? 33 : 21)
  const total = amountFormat.format(weekday + festive)
  doc.fillColor('#161616')

  if (!mergeChoirs) {
    doc.fontSize(15).text(total, left, amountsTop, { lineBreak: false })
    return
  }

  function amountRow(label: string, value: string, rowY: number, size: number) {
    doc.fontSize(size).text(label, left, rowY, { lineBreak: false })
    doc.text(value, right - doc.widthOfString(value), rowY, { lineBreak: false })
  }
  if (!showBreakdown) {
    amountRow(weekday !== 0 ? 'Будний хор:' : 'Праздничный хор:', total, amountsTop, 12)
    return
  }

  amountRow('Будний хор:', amountFormat.format(weekday), amountsTop, 10)
  amountRow('Праздничный хор:', amountFormat.format(festive), amountsTop + 14, 10)
  doc.lineWidth(0.45).strokeColor('#555555')
    .moveTo(left, amountsTop + 30).lineTo(right, amountsTop + 30).stroke()
  amountRow('Итого:', total, amountsTop + 34, 12)
}

export function createPayoutCardsPdf(cards: PayoutCard[], month: string, mergeChoirs: boolean): Promise<Buffer> {
  const [year, monthNumber] = month.split('-')
  const monthName = monthFormat.format(new Date(Date.UTC(2000, Number(monthNumber) - 1)))
  const monthLabel = `${monthName[0].toLocaleUpperCase('ru-RU')}${monthName.slice(1)} ${year} г.`
  const doc = new PDFDocument({
    size: 'A4', layout: 'landscape', margin: 0, autoFirstPage: false,
    info: { Title: `Карточки выплат · ${monthLabel}` },
  })

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    doc.on('data', chunk => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.font(path.join(process.cwd(), 'public', 'fonts', 'NotoSerif-Regular.ttf'))

    const cardsPerPage = COLUMNS * ROWS
    cards.forEach((card, index) => {
      const position = index % cardsPerPage
      if (position === 0) doc.addPage()
      const width = (doc.page.width - 2 * MARGIN - (COLUMNS - 1) * GUTTER) / COLUMNS
      const height = (doc.page.height - 2 * MARGIN - (ROWS - 1) * GUTTER) / ROWS
      const x = MARGIN + (position % COLUMNS) * (width + GUTTER)
      const y = MARGIN + Math.floor(position / COLUMNS) * (height + GUTTER)
      drawCard(doc, card, monthLabel, mergeChoirs, x, y, width, height)
    })
    doc.end()
  })
}
