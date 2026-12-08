import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { PdfSession } from '../floorplan/pdfToImage'

export const PAGES_PER_BATCH = 8

export type PdfPagePickerProps = {
  session: PdfSession
  cache: Map<number, string>
  busy: boolean
  onSelectPage: (pageNumber: number) => void | Promise<void>
  onCancel: () => void
}

function rangeLabel(start: number, end: number, pageCount: number): string {
  return `${start}–${end} / ${pageCount}쪽`
}

export function PdfPagePicker({
  session,
  cache,
  busy,
  onSelectPage,
  onCancel,
}: PdfPagePickerProps) {
  const [batchIndex, setBatchIndex] = useState(0)
  const [thumbnails, setThumbnails] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {}
    cache.forEach((url, pageNumber) => {
      initial[pageNumber] = url
    })
    return initial
  })
  const [jumpValue, setJumpValue] = useState('')
  const [busyPage, setBusyPage] = useState<number | null>(null)

  const batchCount = Math.max(1, Math.ceil(session.pageCount / PAGES_PER_BATCH))
  const start = batchIndex * PAGES_PER_BATCH + 1
  const end = Math.min(session.pageCount, start + PAGES_PER_BATCH - 1)
  const firstBatch = batchIndex === 0
  const lastBatch = batchIndex >= batchCount - 1

  useEffect(() => {
    let cancelled = false
    const pages: number[] = []
    for (let pageNumber = start; pageNumber <= end; pageNumber += 1) {
      pages.push(pageNumber)
    }
    void (async () => {
      for (const pageNumber of pages) {
        if (cancelled) return
        if (cache.has(pageNumber)) continue
        try {
          const thumbnail = await session.renderThumbnail(pageNumber)
          if (cancelled) return
          cache.set(pageNumber, thumbnail.dataUrl)
          setThumbnails(previous => ({ ...previous, [pageNumber]: thumbnail.dataUrl }))
        } catch {
          // 썸네일 한 장이 실패해도 나머지 페이지 선택은 계속한다.
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [cache, session, start, end])

  const selectPage = (pageNumber: number) => {
    if (busy || busyPage !== null) return
    setBusyPage(pageNumber)
    void Promise.resolve(onSelectPage(pageNumber)).finally(() => setBusyPage(null))
  }

  const handleJump = (event: FormEvent) => {
    event.preventDefault()
    const parsed = Number(jumpValue)
    if (!Number.isFinite(parsed) || jumpValue.trim() === '') return
    const clamped = Math.min(session.pageCount, Math.max(1, Math.trunc(parsed)))
    selectPage(clamped)
  }

  return (
    <div className="pdf-picker">
      <div className="pdf-picker-controls">
        <button
          type="button"
          onClick={() => setBatchIndex(index => Math.max(0, index - 1))}
          disabled={firstBatch}
        >
          이전
        </button>
        <span className="pdf-picker-range">{rangeLabel(start, end, session.pageCount)}</span>
        <button
          type="button"
          onClick={() => setBatchIndex(index => Math.min(batchCount - 1, index + 1))}
          disabled={lastBatch}
        >
          다음
        </button>
        <form className="pdf-picker-jump" onSubmit={handleJump}>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={session.pageCount}
            value={jumpValue}
            onChange={event => setJumpValue(event.target.value)}
            aria-label="페이지 번호"
          />
          <button type="submit">열기</button>
        </form>
      </div>
      <div className="pdf-picker-grid">
        {Array.from({ length: end - start + 1 }, (_, index) => {
          const pageNumber = start + index
          const thumbnail = thumbnails[pageNumber]
          return (
            <button
              key={pageNumber}
              type="button"
              className="pdf-picker-card"
              onClick={() => selectPage(pageNumber)}
              disabled={busy || busyPage !== null}
              aria-label={`${pageNumber}쪽`}
            >
              {thumbnail === undefined ? (
                <span className="pdf-picker-placeholder" aria-hidden="true" />
              ) : (
                <img src={thumbnail} alt={`${pageNumber}쪽 미리보기`} />
              )}
              <span className="pdf-picker-page-number">{pageNumber}쪽</span>
            </button>
          )
        })}
      </div>
      <div className="prep-modal-actions">
        {busyPage !== null && <span className="prep-modal-busy">페이지를 불러오는 중…</span>}
        <button type="button" onClick={onCancel}>
          취소
        </button>
      </div>
    </div>
  )
}
