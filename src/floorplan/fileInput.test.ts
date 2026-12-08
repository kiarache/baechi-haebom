import { describe, expect, test } from 'vitest'
import {
  classifyFloorplanFile,
  extractClipboardFile,
  hasDraggedFiles,
  isEditableEventTarget,
} from './fileInput'

describe('classifyFloorplanFile', () => {
  test('PNG/JPEG/WebP 이미지는 image로 분류한다', () => {
    expect(classifyFloorplanFile({ type: 'image/png', name: 'a.png' })).toBe('image')
    expect(classifyFloorplanFile({ type: 'image/jpeg', name: 'a.jpg' })).toBe('image')
    expect(classifyFloorplanFile({ type: 'image/webp', name: 'a.webp' })).toBe('image')
  })

  test('MIME 또는 대소문자 무관 .pdf 확장자는 pdf로 분류한다', () => {
    expect(classifyFloorplanFile({ type: 'application/pdf', name: 'plan' })).toBe('pdf')
    expect(classifyFloorplanFile({ type: '', name: 'LH_PLAN.PDF' })).toBe('pdf')
  })

  test('지원하지 않는 형식은 unsupported로 분류한다', () => {
    expect(classifyFloorplanFile({ type: 'image/gif', name: 'a.gif' })).toBe('unsupported')
    expect(classifyFloorplanFile({ type: 'text/plain', name: 'note.txt' })).toBe('unsupported')
  })
})

describe('extractClipboardFile', () => {
  test('텍스트만 있거나 비어 있으면 none을 반환한다', () => {
    expect(extractClipboardFile(null)).toEqual({ kind: 'none' })
    expect(
      extractClipboardFile({
        items: [{ kind: 'string', getAsFile: () => null }] as unknown as DataTransferItemList,
        files: [] as unknown as FileList,
      }),
    ).toEqual({ kind: 'none' })
  })

  test('items에 지원 이미지 파일이 있으면 첫 번째 지원 파일을 반환한다', () => {
    const unsupported = new File(['x'], 'a.gif', { type: 'image/gif' })
    const png = new File(['x'], 'clip.png', { type: 'image/png' })
    const result = extractClipboardFile({
      items: [
        { kind: 'file', getAsFile: () => unsupported },
        { kind: 'file', getAsFile: () => png },
      ] as unknown as DataTransferItemList,
      files: [] as unknown as FileList,
    })
    expect(result).toEqual({ kind: 'file', file: png })
  })

  test('items가 비어 있으면 files 목록에서 추출한다', () => {
    const pdf = new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' })
    const result = extractClipboardFile({
      items: [] as unknown as DataTransferItemList,
      files: [pdf] as unknown as FileList,
    })
    expect(result).toEqual({ kind: 'file', file: pdf })
  })

  test('지원하지 않는 파일만 있으면 unsupported를 반환한다', () => {
    const txt = new File(['hi'], 'memo.txt', { type: 'text/plain' })
    const result = extractClipboardFile({
      items: [{ kind: 'file', getAsFile: () => txt }] as unknown as DataTransferItemList,
      files: [] as unknown as FileList,
    })
    expect(result).toEqual({ kind: 'unsupported' })
  })
})

describe('hasDraggedFiles / isEditableEventTarget', () => {
  test('dataTransfer.types에 Files가 있을 때만 true를 반환한다', () => {
    expect(hasDraggedFiles({ types: ['Files'] })).toBe(true)
    expect(hasDraggedFiles({ types: ['text/plain'] })).toBe(false)
    expect(hasDraggedFiles(null)).toBe(false)
  })

  test('INPUT, TEXTAREA, SELECT, contentEditable을 편집 대상으로 판별한다', () => {
    const input = document.createElement('input')
    const textarea = document.createElement('textarea')
    const select = document.createElement('select')
    const editable = document.createElement('div')
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    const button = document.createElement('button')

    expect(isEditableEventTarget(input)).toBe(true)
    expect(isEditableEventTarget(textarea)).toBe(true)
    expect(isEditableEventTarget(select)).toBe(true)
    expect(isEditableEventTarget(editable)).toBe(true)
    expect(isEditableEventTarget(button)).toBe(false)
    expect(isEditableEventTarget(null)).toBe(false)
  })
})
