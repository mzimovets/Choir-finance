import path from 'node:path'
import PDFDocument from 'pdfkit'
import { splitName } from './nameFormat'
import type { PayoutCard } from './payoutCards'

const mm = (value: number) => value * 72 / 25.4
const COLUMNS = 2
const ROWS = 5
const MARGIN = mm(7)
const GUTTER = mm(3)
const FACE_WIDTH = mm(70)
const TEXT_INSET = mm(3)
const FLAP_HEIGHT = mm(15.3)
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
  const textWidth = right - left
  const flapFold = y + height - FLAP_HEIGHT
  // После сгиба свободный край клапана поднимается сюда.
  const coveredTop = flapFold - FLAP_HEIGHT

  doc.lineWidth(0.65).strokeColor('#282828').rect(x, y, width, height).stroke()
  doc.save().lineWidth(0.55).strokeColor('#707070').dash(3, { space: 2 })
    .moveTo(leftFold, y).lineTo(leftFold, y + height)
    .moveTo(rightFold, y).lineTo(rightFold, y + height)
    .moveTo(x, flapFold).lineTo(x + width, flapFold).stroke().restore()

  const surname = splitName(card.name).lastName.toLocaleUpperCase('ru-RU')
  doc.fillColor('#161616').fontSize(12)
  doc.fontSize(Math.min(12, 12 * textWidth / doc.widthOfString(surname)))
  const surnameY = y + (coveredTop - y - doc.currentLineHeight()) / 2
  doc.text(surname, left + (textWidth - doc.widthOfString(surname)) / 2, surnameY, { lineBreak: false })

  const heading = `${card.name} · ${monthLabel}`
  const headingY = coveredTop + 1.5
  doc.fontSize(8.5).fillColor('#555555')
  doc.fontSize(Math.min(8.5, 8.5 * textWidth / doc.widthOfString(heading)))
    .text(heading, left, headingY, { lineBreak: false })

  const amountsTop = headingY + 9
  const { weekday = 0, festive = 0 } = card.amounts
  const showBreakdown = mergeChoirs && weekday !== 0 && festive !== 0
  const total = amountFormat.format(weekday + festive)
  doc.fillColor('#161616')

  if (!mergeChoirs) {
    doc.fontSize(12).text(total, left, amountsTop + 3, { lineBreak: false })
    return
  }

  function amountRow(label: string, value: string, rowY: number, size: number) {
    doc.fontSize(size).text(label, left, rowY, { lineBreak: false })
    doc.text(value, right - doc.widthOfString(value), rowY, { lineBreak: false })
  }
  if (!showBreakdown) {
    amountRow(weekday !== 0 ? 'Будний хор:' : 'Праздничный хор:', total, amountsTop + 3, 10)
    return
  }

  amountRow('Будний хор:', amountFormat.format(weekday), amountsTop, 8.5)
  amountRow('Праздничный хор:', amountFormat.format(festive), amountsTop + 9, 8.5)
  doc.lineWidth(0.45).strokeColor('#555555')
    .moveTo(left, amountsTop + 19).lineTo(right, amountsTop + 19).stroke()
  amountRow('Итого:', total, amountsTop + 19, 9)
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
