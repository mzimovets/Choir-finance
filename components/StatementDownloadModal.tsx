'use client'

import { useRef, useState } from 'react'
import { Modal, ModalBody, ModalContent, ModalHeader } from '@heroui/react'

interface Props {
  month: string
  monthLabel: string
  hasEvents: boolean
  downloadTable: () => Promise<Response | undefined>
  downloadFile: (url: string, fallback: string) => Promise<Response | undefined>
  onClose: () => void
}

const buttonStyle = 'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm font-slab font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warm-700 disabled:opacity-40'

export function StatementDownloadModal({ month, monthLabel, hasEvents, downloadTable, downloadFile, onClose }: Props) {
  const [mergeChoirs, setMergeChoirs] = useState(false)
  const [downloading, setDownloading] = useState<'docx' | 'pdf' | null>(null)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)

  async function download(format: 'docx' | 'pdf') {
    dialogRef.current?.focus({ preventScroll: true })
    setDownloading(format)
    setError('')
    try {
      const failure = format === 'docx'
        ? await downloadTable()
        : await downloadFile(`/api/export-cards?month=${month}&merge=${mergeChoirs ? '1' : '0'}`, `Карточки_выплат_${month}.pdf`)
      if (failure) {
        const body = await failure.json().catch(() => null)
        const message = format === 'pdf' && failure.status < 500 && typeof body?.error === 'string'
          ? body.error
          : null
        setError(message || 'Не удалось скачать файл. Попробуйте ещё раз.')
      }
    } catch {
      setError('Не удалось скачать файл. Попробуйте ещё раз.')
    } finally {
      setDownloading(null)
    }
  }

  return (
    <Modal
      ref={dialogRef}
      isOpen
      onClose={onClose}
      placement="center"
      size="sm"
      isDismissable={!downloading}
      isKeyboardDismissDisabled={!!downloading}
      hideCloseButton={!!downloading}
      classNames={{
        wrapper: 'px-4',
        backdrop: 'fixed inset-0 bg-black/40',
        base: 'rounded-2xl border border-warm-200 bg-white text-warm-900 shadow-xl',
        closeButton: 'absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-warm-700 hover:bg-warm-100',
      }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1 pt-5 pb-3 pl-5 pr-14 font-slab text-lg font-semibold">
          Скачать ведомость
          <span className="text-sm font-normal text-warm-700">{monthLabel}</span>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-3 px-5 pb-5">
          <button
            type="button"
            className={`${buttonStyle} border border-warm-200 bg-white hover:bg-warm-50`}
            onClick={() => download('docx')}
            disabled={!hasEvents || !!downloading}
            aria-busy={downloading === 'docx'}
          >
            Таблица ведомости
            <span className="text-xs font-normal text-warm-700">{downloading === 'docx' ? 'Готовим…' : 'DOCX'}</span>
          </button>

          <div className="space-y-3 rounded-xl border border-warm-200 bg-warm-50 p-3">
            <label className="flex min-h-8 cursor-pointer items-center justify-between gap-2 text-sm">
              Объединить оба хора
              <input
                type="checkbox"
                role="switch"
                className="peer sr-only"
                checked={mergeChoirs}
                disabled={!!downloading}
                onChange={(event) => { setMergeChoirs(event.target.checked); setError('') }}
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-11 shrink-0 rounded-full bg-warm-300 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:content-[''] peer-checked:bg-warm-700 peer-checked:after:translate-x-5 peer-disabled:opacity-40 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-warm-700"
              />
            </label>
            <button
              type="button"
              className={`${buttonStyle} bg-warm-700 text-white hover:bg-warm-800`}
              onClick={() => download('pdf')}
              disabled={(!hasEvents && !mergeChoirs) || !!downloading}
              aria-busy={downloading === 'pdf'}
            >
              Карточки для печати
              <span className="text-xs font-normal">{downloading === 'pdf' ? 'Готовим…' : 'PDF · А4'}</span>
            </button>
          </div>
          {!hasEvents && <p className="text-xs text-warm-700">За этот месяц в текущем хоре нет выходов.</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </ModalBody>
      </ModalContent>
    </Modal>
  )
}
