export const UNSUPPORTED_FILE_MESSAGE = '지원하지 않는 파일 형식입니다.'

const SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

export type FloorplanFileKind = 'image' | 'pdf' | 'unsupported'

export type ClipboardExtractResult =
  | { kind: 'none' }
  | { kind: 'file'; file: File }
  | { kind: 'unsupported' }

export function classifyFloorplanFile(file: Pick<File, 'type' | 'name'>): FloorplanFileKind {
  if (SUPPORTED_IMAGE_TYPES.includes(file.type)) return 'image'
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) return 'pdf'
  return 'unsupported'
}

// 클립보드에서 지원 파일을 찾는다. 파일 자체가 없으면 none, 미지원 파일만 있으면 unsupported.
export function extractClipboardFile(
  data: Pick<DataTransfer, 'items' | 'files'> | null | undefined,
): ClipboardExtractResult {
  if (data === null || data === undefined) return { kind: 'none' }
  const collected: File[] = []
  const items = data.items ?? []
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    if (item.kind !== 'file') continue
    const file = item.getAsFile()
    if (file !== null) collected.push(file)
  }
  if (collected.length === 0 && data.files !== null && data.files !== undefined) {
    collected.push(...Array.from(data.files))
  }
  const supported = collected.find(file => classifyFloorplanFile(file) !== 'unsupported')
  if (supported !== undefined) return { kind: 'file', file: supported }
  return collected.length > 0 ? { kind: 'unsupported' } : { kind: 'none' }
}

export function hasDraggedFiles(data: Pick<DataTransfer, 'types'> | null | undefined): boolean {
  if (data === null || data === undefined) return false
  return Array.from(data.types).includes('Files')
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tagName = target.tagName
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    target.isContentEditable === true
  )
}
