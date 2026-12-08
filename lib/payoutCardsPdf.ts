import path from 'node:path'
import PDFDocument from 'pdfkit'
import type { PayoutCard } from './payoutCards'

const mm = (value: number) => value * 72 / 25.4
const COLUMNS = 2
const ROWS = 5
const CARD_WIDTH = mm(140)
const CARD_HEIGHT = mm(36.8)
const FACE_WIDTH = mm(70)
const TEXT_INSET = mm(3)
const FLAP_HEIGHT = mm(18)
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
) {
  const leftFold = x + (CARD_WIDTH - FACE_WIDTH) / 2
  const rightFold = leftFold + FACE_WIDTH
  const left = leftFold + TEXT_INSET
  const right = rightFold - TEXT_INSET
  const textWidth = right - left
  const flapFold = y + CARD_HEIGHT - FLAP_HEIGHT

  doc.save().lineWidth(0.55).strokeColor('#707070').dash(3, { space: 2 })
    .moveTo(leftFold, y).lineTo(leftFold, y + CARD_HEIGHT)
    .moveTo(rightFold, y).lineTo(rightFold, y + CARD_HEIGHT)
    .moveTo(x, flapFold).lineTo(x + CARD_WIDTH, flapFold).stroke().restore()

  const heading = `${card.name} · ${monthLabel}`
  doc.fillColor('#161616').fontSize(12)
  doc.fontSize(Math.min(12, 12 * textWidth / doc.widthOfString(heading)))
  const headingY = y + (flapFold - y - doc.currentLineHeight()) / 2
  doc.text(heading, left + (textWidth - doc.widthOfString(heading)) / 2, headingY, { lineBreak: false })

  const { weekday = 0, festive = 0 } = card.amounts
  const showBreakdown = mergeChoirs && weekday !== 0 && festive !== 0
  const total = amountFormat.format(weekday + festive)
  const amountsTop = flapFold + (showBreakdown ? 5 : 17)

  function amountRow(label: string, value: string, rowY: number, size: number) {
    doc.fontSize(size).text(label, left, rowY, { lineBreak: false })
    doc.text(value, right - doc.widthOfString(value), rowY, { lineBreak: false })
  }
  if (!mergeChoirs) {
    doc.fontSize(14)
    doc.text(total, left + (textWidth - doc.widthOfString(total)) / 2, amountsTop, { lineBreak: false })
  } else if (showBreakdown) {
    amountRow('Будний хор:', amountFormat.format(weekday), amountsTop, 9)
    amountRow('Праздничный хор:', amountFormat.format(festive), amountsTop + 13, 9)
    doc.lineWidth(0.45).strokeColor('#555555')
      .moveTo(left, amountsTop + 26).lineTo(right, amountsTop + 26).stroke()
    amountRow('Итого:', total, amountsTop + 28, 9.5)
  } else {
    amountRow(weekday !== 0 ? 'Будний хор:' : 'Праздничный хор:', total, amountsTop, 11)
  }
}

export function createPayoutCardsPdf(cards: PayoutCard[], month: string, mergeChoirs: boolean): Promise<Buffer> {
  const [year, monthNumber] = month.split('-')
  const monthName = monthFormat.format(new Date(Date.UTC(2000, Number(monthNumber) - 1)))
  const monthLabel = `${monthName[0].toLocaleUpperCase('ru-RU')}${monthName.slice(1)} ${year}г.`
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
      const column = position % COLUMNS
      const row = Math.floor(position / COLUMNS)
      const x = (doc.page.width - COLUMNS * CARD_WIDTH) / 2 + column * CARD_WIDTH
      const y = (doc.page.height - ROWS * CARD_HEIGHT) / 2 + row * CARD_HEIGHT
      const right = x + CARD_WIDTH
      const bottom = y + CARD_HEIGHT

      // Общие границы уже нарисованы у карточек сверху и слева.
      doc.lineWidth(0.65).strokeColor('#282828').moveTo(right, y).lineTo(right, bottom).lineTo(x, bottom)
      if (column === 0) doc.lineTo(x, y)
      if (row === 0) doc.moveTo(x, y).lineTo(right, y)
      doc.stroke()
      drawCard(doc, card, monthLabel, mergeChoirs, x, y)
    })
    doc.end()
  })
}
