# 배치해봄 1단계: LH 도면 준비 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 파일 선택·드래그앤드롭·클립보드 붙여넣기(`Ctrl+V`)로 올린 이미지와 PDF를 원본 해상도에서 다중 페이지 선택·90° 회전·사각 자르기할 수 있는 `"도면 준비"` 모달을 구현하고, 확정 시에만 `2000px JPEG`로 변환해 기존 평면도 흐름에 반영한다.

**Architecture:** 입력 파일 판별(`src/floorplan/fileInput.ts`)과 회전·자르기 좌표 수학 및 단일 패스 캔버스 변환(`src/floorplan/cropTransform.ts`)을 순수 모듈로 분리한다. 이미지 원본 로드(`loadImageFile`)와 지연 로드되는 PDF 세션(`openPdfSession`, 8쪽 배치 썸네일 + 고해상도 단일 페이지 렌더)을 `"도면 준비"` 모달(`FloorplanPrepModal`, `PdfPagePicker`, `CropEditor`)에 연결하고, `App.tsx`는 드래그앤드롭·붙여넣기·단축키 격리·자원 정리를 소유한다.

**Tech Stack:** Vite `^8.4.0`, React `^19.3.1`, TypeScript `~7.0.2`, `pdfjs-dist` `^6.5.438`, HTML5 Canvas + Pointer Events, Vitest + jsdom (`@testing-library/react` 없음 — DOM 테스트는 `react-dom/client`의 `createRoot` + `react`의 `act` 사용), `oxlint`.

**Spec:** `docs/superpowers/specs/2026-12-08-floorplan-prep-design.md`

## Global Constraints

- 서버·로그인·외부 API 없음(기존 OCR CDN 제외), 앱 이름 `배치해봄`, LH 로고 사용 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음, `vite.config.ts`의 `base: './'` 유지.
- 새 npm 패키지 추가 금지(기존 의존성만 사용). `Project` 저장 스키마(`version: 1`) 변경 금지.
- `pdfjs-dist`는 PDF 파일 처리 시에만 동적 `import('./floorplan/pdfToImage')`로 지연 로드한다(초기 번들에 정적 import 금지).
- 오프라인 PWA 환경에서 이미지/PDF 업로드·페이지 선택·회전·자르기 전 과정이 네트워크 없이 동작해야 한다.
- TypeScript / 린트 제약: `tsconfig.app.json`은 `strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`이며 `node` 타입을 포함하지 않는다. `src/` 아래에서 `node:*` import 금지, 타입 전용 import는 `import type` 필수, `.tsx` 파일은 `oxlint`(`react/only-export-components`) 준수를 위해 컴포넌트·타입·상수만 export한다.
- 기존 호환 유지: `src/floorplan/loadImage.ts`의 `MAX_SIDE_PX`, `fitWithin`, `canvasToFloorplan`, `dataUrlToGray`, `imageFileToDataUrl` 및 `src/floorplan/pdfToImage.ts`의 `pdfFileToDataUrl` 계약을 유지한다.
- 고정 오류·안내 문구:
  - 미지원 형식: `'지원하지 않는 파일 형식입니다.'`
  - 이미지 로드 실패: `'이미지를 열 수 없습니다.'`
  - PDF 로드 실패: `'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'`
  - 캔버스 오류: `'이미지를 처리할 수 없습니다.'`
  - 드롭 오버레이: `'평면도 이미지 또는 PDF를 놓아 주세요'`
  - 빈 캔버스 안내: `'평면도 이미지나 PDF를 올리거나 끌어다 놓으세요. (붙여넣기 가능)'`
  - 모달 제목: `'도면 준비'`
  - 버튼 문구: `'이전'`, `'다음'`, `'열기'`, `'↺ 왼쪽 90°'`, `'↻ 오른쪽 90°'`, `'영역 초기화'`, `'다른 페이지'`, `'취소'`, `'이 도면 사용'`
- 모든 버튼과 자르기 핸들의 포인터 터치 영역은 최소 `44×44px`을 확보한다.
- 매 태스크 완료 후 `npm test`, `npm run lint`, 최종 완료 시 `npm run build`까지 통과해야 한다.

## Review Focus

1. 초대형 건축 PDF(예: `2400×1800pt`)나 극단적 종횡비 페이지에서도 `computePdfRenderScale`이 긴 변 `4096px`과 면적 `16_000_000px` 상한을 동시에 넘지 않는다 (Task 3).
2. 8방향 자르기 핸들을 반대편 끝 너머까지 드래그해도 `w >= MIN_CROP_RATIO`, `h >= MIN_CROP_RATIO`, `[0, 1]` 범위 불변식이 깨지지 않으며 `computeCropPixelRect`는 최소 `1px` 크기를 보장한다 (Task 2).
3. 준비 모달이 열려 있는 동안 뒤쪽 캔버스의 `R`/`Delete`/`Backspace`가 선택된 가구를 회전·삭제하지 않고 `Esc`는 모달만 닫으며, `<input>`/`<textarea>` 포커스 중 붙여넣기와 텍스트만 붙여넣기는 가로채지 않는다 (Task 5).
4. 다중 PDF 배치 이동·페이지 전환·취소·재업로드·언마운트 과정에서 늦게 끝난 비동기 결과가 화면을 덮어쓰지 않고, `PdfSession.destroy()`와 `LoadedImage.cleanup()`이 누수 없이 멱등 호출된다 (Task 3, Task 4, Task 5).
5. `90°`/`180°`/`270°` 회전과 부분 자르기를 함께 적용해 `exportPreparedFloorplan`을 호출할 때 중간 초대형 캔버스 없이 단일 출력 캔버스(`<= 2000px`)에 정확한 회전 원점 평행이동과 자르기 오프셋이 적용된다 (Task 2).

---

## File Structure

| 파일 | 책임 |
| --- | --- |
| `src/floorplan/fileInput.ts` | 지원 파일 분류(`classifyFloorplanFile`), 클립보드 파일 추출(`extractClipboardFile`), 파일 드래그 판별(`hasDraggedFiles`), 입력 포커스 판별(`isEditableEventTarget`) |
| `src/floorplan/fileInput.test.ts` | `fileInput` 순수 함수 단위 테스트 |
| `src/floorplan/cropTransform.ts` | 90° 회전/자르기 정규화 좌표 수학, 8방향 리사이즈/이동 클램핑, 단일 패스 `exportPreparedFloorplan`, 미리보기 캔버스 렌더 `renderRotatedPreview` |
| `src/floorplan/cropTransform.test.ts` | `cropTransform` 좌표 수학 및 단일 패스 변환 행렬 단위 테스트 |
| `src/floorplan/loadImage.ts` | 기존 export 유지 + 원본 해상도 이미지 로드 `loadImageFile` (`LoadedImage`) 추가 |
| `src/floorplan/loadImage.test.ts` | 기존 테스트 유지 + `loadImageFile` 성공/실패/멱등 `cleanup` 테스트 추가 |
| `src/floorplan/pdfToImage.ts` | `computePdfRenderScale`, 다중 페이지 `openPdfSession` (`PdfSession`, `RenderedPdfPage`, `PdfThumbnail`), 기존 `pdfFileToDataUrl`의 세션 기반 리팩터링 |
| `src/floorplan/pdfToImage.test.ts` | 기존 테스트 유지 + `computePdfRenderScale` 상한 및 `openPdfSession` 단위 테스트 추가 |
| `src/components/PdfPagePicker.tsx` | 8쪽 단위 순차 썸네일 렌더 + 세션 캐시 + `이전`/`다음` + 페이지 번호 직접 입력 `열기` UI |
| `src/components/CropEditor.tsx` | 회전 미리보기 + 4방향 마스크 + 3×3 가이드 + 8방향 44px Pointer Capture 핸들 + 이동 + 액션 바 |
| `src/components/FloorplanPrepModal.tsx` | `role="dialog"` `aria-modal="true"` 모달 셸, `select-page`↔`crop` 전환, 비동기 시퀀스 방어, `Esc`/`Enter` 키보드 처리, `exportPreparedFloorplan` 호출 |
| `src/components/FloorplanPrepModal.test.tsx` | 다중 PDF 배치 페이징·직접 페이지 열기·복귀·회전·초기화·`Esc`·확정 DOM 테스트 |
| `src/components/PlanCanvas.tsx` | 빈 상태 안내 문구 갱신 |
| `src/App.tsx` | `prepSession` 상태, 통합 `handleFile`, 드래그앤드롭 + 드롭 오버레이, `paste` 리스너, 전역 단축키 격리, `FloorplanPrepModal` 연결, 언마운트 정리 |
| `src/App.css` | `.drop-overlay`, `.prep-modal-*`, `.pdf-picker-*`, `.crop-editor-*` 스타일(모바일 360px, 44px 터치, 안전영역) |
| `src/App.prep.test.tsx` | `App` 통합 테스트(업로드·취소 비파괴·확정 반영·클립보드 붙여넣기·드래그앤드롭·단축키 격리·언마운트 정리) |

---

### Task 1: 입력 파일 분류 · 클립보드/드래그 추출 순수 모듈

**Files:**
- Create: `src/floorplan/fileInput.ts`
- Test: `src/floorplan/fileInput.test.ts`

**Interfaces:**
- Produces:
  - `export const UNSUPPORTED_FILE_MESSAGE = '지원하지 않는 파일 형식입니다.'`
  - `export type FloorplanFileKind = 'image' | 'pdf' | 'unsupported'`
  - `export type ClipboardExtractResult = { kind: 'none' } | { kind: 'file'; file: File } | { kind: 'unsupported' }`
  - `export function classifyFloorplanFile(file: Pick<File, 'type' | 'name'>): FloorplanFileKind`
  - `export function extractClipboardFile(data: Pick<DataTransfer, 'items' | 'files'> | null | undefined): ClipboardExtractResult`
  - `export function hasDraggedFiles(data: Pick<DataTransfer, 'types'> | null | undefined): boolean`
  - `export function isEditableEventTarget(target: EventTarget | null): boolean`

- [ ] **Step 1: 실패하는 단위 테스트 `src/floorplan/fileInput.test.ts` 작성**

```ts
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
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx vitest run src/floorplan/fileInput.test.ts`
Expected: FAIL (`Cannot find module './fileInput'`)

- [ ] **Step 3: `src/floorplan/fileInput.ts` 구현**

`SUPPORTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']`를 사용해 `classifyFloorplanFile`, `extractClipboardFile`, `hasDraggedFiles`, `isEditableEventTarget`을 구현한다. `extractClipboardFile`은 `data.items`에서 `item.kind === 'file'`인 `getAsFile()` 결과를 먼저 모으고, 비어 있으면 `Array.from(data.files ?? [])`를 폴백으로 사용한다. 수집된 파일 중 `classifyFloorplanFile(file) !== 'unsupported'`인 첫 파일을 `{ kind: 'file', file }`로 반환하고, 수집된 파일이 1개 이상이나 모두 미지원이면 `{ kind: 'unsupported' }`, 0개면 `{ kind: 'none' }`을 반환한다.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/floorplan/fileInput.test.ts; npm run lint`
Expected: PASS (0 errors)

- [ ] **Step 5: 커밋**

```sh
git add src/floorplan/fileInput.ts src/floorplan/fileInput.test.ts
git commit -m "feat(floorplan): add file classification and clipboard/drop helpers"
```

---

### Task 2: 회전 · 자르기 순수 수학 및 단일 패스 캔버스 변환

**Files:**
- Create: `src/floorplan/cropTransform.ts`
- Test: `src/floorplan/cropTransform.test.ts`

**Interfaces:**
- Consumes:
  - `fitWithin`, `MAX_SIDE_PX` from `./loadImage`
  - `Rotation` from `../model/types`
- Produces:
  - `export type QuarterRotation = Rotation`
  - `export type NormalizedRect = { x: number; y: number; w: number; h: number }`
  - `export type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e'`
  - `export type PixelRect = { sx: number; sy: number; sw: number; sh: number }`
  - `export type PreparedFloorplan = { dataUrl: string; widthPx: number; heightPx: number }`
  - `export const FULL_CROP: NormalizedRect = { x: 0, y: 0, w: 1, h: 1 }`
  - `export const MIN_CROP_RATIO = 0.05`
  - `export const PREVIEW_MAX_SIDE_PX = 1200`
  - `export function rotateQuarter(current: QuarterRotation, delta: -90 | 90): QuarterRotation`
  - `export function rotatedDimensions(srcW: number, srcH: number, rotation: QuarterRotation): { w: number; h: number }`
  - `export function rotateCropRect(rect: NormalizedRect, delta: -90 | 90): NormalizedRect`
  - `export function resizeCropRect(start: NormalizedRect, handle: CropHandle, dx: number, dy: number): NormalizedRect`
  - `export function computeCropPixelRect(rotatedW: number, rotatedH: number, crop: NormalizedRect): PixelRect`
  - `export function computeOutputDimensions(srcW: number, srcH: number, rotation: QuarterRotation, crop: NormalizedRect): { w: number; h: number }`
  - `export function isFullCrop(crop: NormalizedRect): boolean`
  - `export function applyQuarterRotationTransform(ctx: CanvasRenderingContext2D, srcW: number, srcH: number, rotation: QuarterRotation): void`
  - `export function exportPreparedFloorplan(source: CanvasImageSource, srcW: number, srcH: number, rotation: QuarterRotation, crop: NormalizedRect): PreparedFloorplan`
  - `export function renderRotatedPreview(canvas: HTMLCanvasElement, source: CanvasImageSource, srcW: number, srcH: number, rotation: QuarterRotation, maxSidePx?: number): { widthPx: number; heightPx: number }`

- [ ] **Step 1: 실패하는 단위 테스트 `src/floorplan/cropTransform.test.ts` 작성**

```ts
import { describe, expect, test, vi } from 'vitest'
import {
  FULL_CROP,
  MIN_CROP_RATIO,
  applyQuarterRotationTransform,
  computeCropPixelRect,
  computeOutputDimensions,
  exportPreparedFloorplan,
  isFullCrop,
  resizeCropRect,
  rotateCropRect,
  rotateQuarter,
  rotatedDimensions,
} from './cropTransform'

describe('회전 및 자르기 좌표 수학', () => {
  test('rotateQuarter는 0/90/180/270 사이를 순환한다', () => {
    expect(rotateQuarter(0, 90)).toBe(90)
    expect(rotateQuarter(270, 90)).toBe(0)
    expect(rotateQuarter(0, -90)).toBe(270)
    expect(rotateQuarter(90, -90)).toBe(0)
  })

  test('rotatedDimensions는 90/270도에서 가로세로를 바꾼다', () => {
    expect(rotatedDimensions(1600, 900, 0)).toEqual({ w: 1600, h: 900 })
    expect(rotatedDimensions(1600, 900, 90)).toEqual({ w: 900, h: 1600 })
    expect(rotatedDimensions(1600, 900, 180)).toEqual({ w: 1600, h: 900 })
    expect(rotatedDimensions(1600, 900, 270)).toEqual({ w: 900, h: 1600 })
  })

  test('rotateCropRect는 시계/반시계 90도 회전 시 영역을 함께 돌리고 4회 회전하면 원복한다', () => {
    const rect = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }
    const cw = rotateCropRect(rect, 90)
    expect(cw.x).toBeCloseTo(0.4, 6)
    expect(cw.y).toBeCloseTo(0.1, 6)
    expect(cw.w).toBeCloseTo(0.4, 6)
    expect(cw.h).toBeCloseTo(0.3, 6)

    const back = rotateCropRect(cw, -90)
    expect(back.x).toBeCloseTo(rect.x, 6)
    expect(back.y).toBeCloseTo(rect.y, 6)
    expect(back.w).toBeCloseTo(rect.w, 6)
    expect(back.h).toBeCloseTo(rect.h, 6)

    expect(rotateCropRect(FULL_CROP, 90)).toEqual(FULL_CROP)
    expect(isFullCrop(FULL_CROP)).toBe(true)
    expect(isFullCrop(rect)).toBe(false)
  })

  test('resizeCropRect(move)는 크기를 유지하고 [0, 1] 경계로 클램프한다', () => {
    const start = { x: 0.2, y: 0.3, w: 0.5, h: 0.4 }
    expect(resizeCropRect(start, 'move', -0.9, 0.9)).toEqual({ x: 0, y: 0.6, w: 0.5, h: 0.4 })
    expect(resizeCropRect(start, 'move', 0.9, -0.9)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.4 })
  })

  test('resizeCropRect는 8방향 핸들을 반대편 너머로 끌어도 MIN_CROP_RATIO와 [0, 1]을 지킨다', () => {
    const start = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 }
    const nw = resizeCropRect(start, 'nw', 0.9, 0.9)
    expect(nw.w).toBeCloseTo(MIN_CROP_RATIO, 6)
    expect(nw.h).toBeCloseTo(MIN_CROP_RATIO, 6)
    expect(nw.x + nw.w).toBeCloseTo(0.6, 6)
    expect(nw.y + nw.h).toBeCloseTo(0.6, 6)

    const se = resizeCropRect(start, 'se', -0.9, -0.9)
    expect(se.x).toBeCloseTo(0.2, 6)
    expect(se.y).toBeCloseTo(0.2, 6)
    expect(se.w).toBeCloseTo(MIN_CROP_RATIO, 6)
    expect(se.h).toBeCloseTo(MIN_CROP_RATIO, 6)

    const outOfBounds = resizeCropRect(start, 'ne', 2, -2)
    expect(outOfBounds.x).toBeCloseTo(0.2, 6)
    expect(outOfBounds.y).toBeCloseTo(0, 6)
    expect(outOfBounds.x + outOfBounds.w).toBeCloseTo(1, 6)
    expect(outOfBounds.y + outOfBounds.h).toBeCloseTo(0.6, 6)
  })

  test('computeCropPixelRect와 computeOutputDimensions는 최소 1px과 최대 2000px을 보장한다', () => {
    expect(computeCropPixelRect(3000, 2000, { x: 0.25, y: 0.1, w: 0.5, h: 0.5 })).toEqual({
      sx: 750,
      sy: 200,
      sw: 1500,
      sh: 1000,
    })
    expect(computeCropPixelRect(10, 10, { x: 0.99, y: 0.99, w: 0.001, h: 0.001 })).toEqual({
      sx: 9,
      sy: 9,
      sw: 1,
      sh: 1,
    })
    expect(computeOutputDimensions(4000, 3000, 90, { x: 0, y: 0, w: 1, h: 1 })).toEqual({
      w: 1500,
      h: 2000,
    })
  })
})

describe('단일 패스 회전·자르기 캔버스 변환', () => {
  test('applyQuarterRotationTransform은 각도별 정확한 원점 이동과 회전을 적용한다', () => {
    const ctx = {
      translate: vi.fn(),
      rotate: vi.fn(),
    } as unknown as CanvasRenderingContext2D

    applyQuarterRotationTransform(ctx, 800, 600, 90)
    expect(ctx.translate).toHaveBeenCalledWith(600, 0)
    expect(ctx.rotate).toHaveBeenCalledWith(Math.PI / 2)

    vi.mocked(ctx.translate).mockClear()
    vi.mocked(ctx.rotate).mockClear()
    applyQuarterRotationTransform(ctx, 800, 600, 180)
    expect(ctx.translate).toHaveBeenCalledWith(800, 600)
    expect(ctx.rotate).toHaveBeenCalledWith(Math.PI)

    vi.mocked(ctx.translate).mockClear()
    vi.mocked(ctx.rotate).mockClear()
    applyQuarterRotationTransform(ctx, 800, 600, 270)
    expect(ctx.translate).toHaveBeenCalledWith(0, 800)
    expect(ctx.rotate).toHaveBeenCalledWith((Math.PI * 3) / 2)
  })

  test('exportPreparedFloorplan은 출력 캔버스 1장만 만들고 회전+자르기+2000px 축소를 한 번에 수행한다', () => {
    const calls: string[] = []
    const fakeCtx = {
      fillStyle: '',
      fillRect: vi.fn(() => calls.push('fillRect')),
      scale: vi.fn((x: number, y: number) => calls.push(`scale:${x}:${y}`)),
      translate: vi.fn((x: number, y: number) => calls.push(`translate:${x}:${y}`)),
      rotate: vi.fn((rad: number) => calls.push(`rotate:${rad.toFixed(2)}`)),
      drawImage: vi.fn(() => calls.push('drawImage')),
    }
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => fakeCtx),
      toDataURL: vi.fn(() => 'data:image/jpeg;base64,OK'),
    }
    const createSpy = vi
      .spyOn(document, 'createElement')
      .mockReturnValue(fakeCanvas as unknown as HTMLCanvasElement)

    const result = exportPreparedFloorplan(
      {} as CanvasImageSource,
      4000,
      2000,
      90,
      { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
    )

    expect(createSpy).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      dataUrl: 'data:image/jpeg;base64,OK',
      widthPx: 1000,
      heightPx: 2000,
    })
    expect(fakeCanvas.width).toBe(1000)
    expect(fakeCanvas.height).toBe(2000)
    expect(fakeCtx.fillStyle).toBe('#ffffff')
    expect(fakeCanvas.toDataURL).toHaveBeenCalledWith('image/jpeg', 0.85)
    expect(calls).toEqual([
      'fillRect',
      'scale:1:1',
      'translate:-500:-1000',
      'translate:2000:0',
      `rotate:${(Math.PI / 2).toFixed(2)}`,
      'drawImage',
    ])
  })
})
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx vitest run src/floorplan/cropTransform.test.ts`
Expected: FAIL (`Cannot find module './cropTransform'`)

- [ ] **Step 3: `src/floorplan/cropTransform.ts` 구현**

- `rotateCropRect`:
  - `delta === 90`: `x = 1 - (rect.y + rect.h)`, `y = rect.x`, `w = rect.h`, `h = rect.w`
  - `delta === -90`: `x = rect.y`, `y = 1 - (rect.x + rect.w)`, `w = rect.h`, `h = rect.w`
  - 각 좌표를 `[0, 1]`로 클램프하고 `x + w > 1` / `y + h > 1` 오차를 잘라낸다.
- `resizeCropRect`:
  - `left = start.x`, `top = start.y`, `right = start.x + start.w`, `bottom = start.y + start.h`.
  - `handle === 'move'`이면 `x = clamp(left + dx, 0, 1 - start.w)`, `y = clamp(top + dy, 0, 1 - start.h)`.
  - 그 외 `handle`에 `'w'` 포함 시 `left = clamp(left + dx, 0, right - MIN_CROP_RATIO)`, `'e'` 포함 시 `right = clamp(right + dx, left + MIN_CROP_RATIO, 1)`, `'n'` 포함 시 `top = clamp(top + dy, 0, bottom - MIN_CROP_RATIO)`, `'s'` 포함 시 `bottom = clamp(bottom + dy, top + MIN_CROP_RATIO, 1)`.
- `exportPreparedFloorplan`: `rotatedDimensions` → `computeCropPixelRect` → `fitWithin(sw, sh, MAX_SIDE_PX)` 후 출력 캔버스 1장에 `#ffffff` 배경을 채우고 `ctx.scale(out.w / sw, out.h / sh)` → `ctx.translate(-sx, -sy)` → `applyQuarterRotationTransform(ctx, srcW, srcH, rotation)` → `ctx.drawImage(source, 0, 0, srcW, srcH)` 순서로 그린 뒤 `canvas.toDataURL('image/jpeg', 0.85)` 반환. `ctx === null`이면 `new Error('이미지를 처리할 수 없습니다.')` throw.
- `renderRotatedPreview`: `rotatedDimensions` → `fitWithin(rot.w, rot.h, maxSidePx)`로 전달받은 `canvas` 크기를 설정하고 `#ffffff` 배경 + `ctx.scale(out.w / rot.w, out.h / rot.h)` + `applyQuarterRotationTransform` + `ctx.drawImage(source, 0, 0, srcW, srcH)`를 그린다.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/floorplan/cropTransform.test.ts; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/floorplan/cropTransform.ts src/floorplan/cropTransform.test.ts
git commit -m "feat(floorplan): add rotation and crop math with single-pass export"
```

---

### Task 3: 원본 해상도 이미지 로더 및 다중 페이지 PDF 세션

**Files:**
- Modify: `src/floorplan/loadImage.ts:52-69`
- Modify: `src/floorplan/loadImage.test.ts:1-10`
- Modify: `src/floorplan/pdfToImage.ts:1-37`
- Modify: `src/floorplan/pdfToImage.test.ts:1-8`

**Interfaces:**
- Consumes:
  - `classifyFloorplanFile`, `UNSUPPORTED_FILE_MESSAGE` from `./fileInput`
  - `canvasToFloorplan`, `fitWithin` from `./loadImage`
- Produces:
  - In `src/floorplan/loadImage.ts`:
    - `export type LoadedImage = { source: HTMLImageElement; widthPx: number; heightPx: number; cleanup: () => void }`
    - `export async function loadImageFile(file: File): Promise<LoadedImage>`
    - 기존 `MAX_SIDE_PX`, `fitWithin`, `canvasToFloorplan`, `dataUrlToGray`, `imageFileToDataUrl` 유지
  - In `src/floorplan/pdfToImage.ts`:
    - `export const PDF_ERROR_MESSAGE = 'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'`
    - `export const PDF_TARGET_LONG_SIDE_PX = 3000`
    - `export const PDF_MAX_SIDE_PX = 4096`
    - `export const PDF_MAX_AREA_PX = 16_000_000`
    - `export const PDF_THUMBNAIL_MAX_SIDE_PX = 240`
    - `export type PdfThumbnail = { dataUrl: string; widthPx: number; heightPx: number }`
    - `export type RenderedPdfPage = { canvas: HTMLCanvasElement; widthPx: number; heightPx: number }`
    - `export type PdfSession = { pageCount: number; renderThumbnail: (pageNumber: number, maxSidePx?: number) => Promise<PdfThumbnail>; renderPage: (pageNumber: number) => Promise<RenderedPdfPage>; destroy: () => Promise<void> }`
    - `export function computePdfRenderScale(baseW: number, baseH: number): number`
    - `export async function openPdfSession(file: File): Promise<PdfSession>`
    - 기존 `pdfFileToDataUrl(file: File)` 유지(내부적으로 `openPdfSession` 사용)

- [ ] **Step 1: 실패하는 단위 테스트 추가 (`loadImage.test.ts`, `pdfToImage.test.ts`)**

`src/floorplan/loadImage.test.ts`에 아래 테스트를 추가한다:
- `loadImageFile`: 지원하지 않는 형식은 `'지원하지 않는 파일 형식입니다.'`로 거부.
- `loadImageFile`: `decode()` 실패 시 `URL.revokeObjectURL`을 즉시 호출하고 `'이미지를 열 수 없습니다.'`로 거부.
- `loadImageFile`: 성공 시 `{ source, widthPx, heightPx, cleanup }`을 반환하고, `cleanup()`을 두 번 호출해도 `URL.revokeObjectURL`은 정확히 1회만 호출된다.

`src/floorplan/pdfToImage.test.ts`에 `vi.mock('pdfjs-dist', ...)`와 함께 아래 테스트를 추가한다:
- `computePdfRenderScale`:
  - A4(`595 × 842`): `scale`이 `3` (`PDF_MAX_SCALE`)이고 결과 긴 변이 `2526px` 이하.
  - A1 초대형 도면(`2400 × 1800`): 결과 긴 변 `<= 4096`이고 면적 `(2400 * scale) * (1800 * scale) <= 16_000_000`.
  - 극단적 파노라마(`5000 × 1000`): 결과 긴 변 `<= 4096`.
- `openPdfSession`:
  - 지원하지 않는 형식 거부(`'지원하지 않는 파일 형식입니다.'`).
  - `getDocument`가 실패하면 `loadingTask.destroy()` 호출 후 `PDF_ERROR_MESSAGE` 예외.
  - 다중 페이지(예: `numPages = 5`) 세션에서 `pageCount === 5`, `renderThumbnail(2)`가 흰 배경 + JPEG `dataUrl` 반환, `renderPage(3)`가 `getPage(3)`로 고해상도 캔버스 반환, `destroy()`를 2회 호출해도 `loadingTask.destroy()`는 1회만 호출.

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx vitest run src/floorplan/loadImage.test.ts src/floorplan/pdfToImage.test.ts`
Expected: FAIL (`loadImageFile`, `computePdfRenderScale`, `openPdfSession` 미정의)

- [ ] **Step 3: `src/floorplan/loadImage.ts`와 `src/floorplan/pdfToImage.ts` 구현**

- `src/floorplan/loadImage.ts`:
  - `loadImageFile(file)` 구현(`classifyFloorplanFile(file) !== 'image'`면 `UNSUPPORTED_FILE_MESSAGE` throw, `URL.createObjectURL` + `img.decode()`, `revoked` 플래그로 멱등 `cleanup()`).
  - 기존 `imageFileToDataUrl(file)`은 `loadImageFile(file)`을 호출해 `try { return canvasToFloorplan(...) } finally { loaded.cleanup() }`로 단순화한다.
- `src/floorplan/pdfToImage.ts`:
  - `computePdfRenderScale(baseW, baseH)`:
    - `baseW <= 0 || baseH <= 0`이면 `1` 반환.
    - `longest = Math.max(baseW, baseH)`, `area = baseW * baseH`.
    - `desired = Math.min(3, Math.max(2, PDF_TARGET_LONG_SIDE_PX / longest))`
    - `safeCap = Math.min(PDF_MAX_SIDE_PX / longest, Math.sqrt(PDF_MAX_AREA_PX / area))`
    - `return Math.min(desired, safeCap)`
  - `openPdfSession(file)`:
    - `classifyFloorplanFile(file) !== 'pdf'`면 `UNSUPPORTED_FILE_MESSAGE` throw.
    - `getDocument({ data })`로 `pdf`를 열고 `pdf.numPages < 1`이면 실패 처리. 실패 시 `await loadingTask?.destroy()` 후 `PDF_ERROR_MESSAGE` throw.
    - `renderThumbnail(pageNumber, maxSidePx = PDF_THUMBNAIL_MAX_SIDE_PX)`: `baseViewport`에서 `fitWithin` 비율로 scale을 계산해 흰 배경 `#ffffff`을 채운 캔버스에 `page.render({ canvas, viewport })` 후 `canvas.toDataURL('image/jpeg', 0.75)` 반환.
    - `renderPage(pageNumber)`: `computePdfRenderScale`로 viewport를 만들고 흰 배경 `#ffffff`을 채운 캔버스에 `page.render({ canvas, viewport })` 후 `{ canvas, widthPx: canvas.width, heightPx: canvas.height }` 반환.
    - `destroy()`: `destroyed` 플래그로 멱등하게 `await loadingTask.destroy()` 실행.
  - `pdfFileToDataUrl(file)`: `openPdfSession(file)` → `renderPage(1)` → `canvasToFloorplan(...)` → `finally { await session.destroy() }`.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/floorplan/loadImage.test.ts src/floorplan/pdfToImage.test.ts; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/floorplan/loadImage.ts src/floorplan/loadImage.test.ts src/floorplan/pdfToImage.ts src/floorplan/pdfToImage.test.ts
git commit -m "feat(floorplan): add raw image loader and multi-page PDF session"
```

---

### Task 4: 도면 준비 모달 UI (`PdfPagePicker`, `CropEditor`, `FloorplanPrepModal`)

**Files:**
- Create: `src/components/PdfPagePicker.tsx`
- Create: `src/components/CropEditor.tsx`
- Create: `src/components/FloorplanPrepModal.tsx`
- Test: `src/components/FloorplanPrepModal.test.tsx`

**Interfaces:**
- Consumes:
  - `LoadedImage` from `../floorplan/loadImage`
  - `PdfSession`, `RenderedPdfPage` from `../floorplan/pdfToImage`
  - `CropHandle`, `FULL_CROP`, `NormalizedRect`, `PreparedFloorplan`, `QuarterRotation`, `computeOutputDimensions`, `exportPreparedFloorplan`, `isFullCrop`, `renderRotatedPreview`, `resizeCropRect`, `rotateCropRect`, `rotateQuarter`, `rotatedDimensions` from `../floorplan/cropTransform`
- Produces:
  - `export type PrepSource = { kind: 'image'; image: LoadedImage } | { kind: 'pdf'; session: PdfSession; initialPage: RenderedPdfPage | null }`
  - `export type FloorplanPrepModalProps = { source: PrepSource; onApply: (prepared: PreparedFloorplan) => void; onCancel: () => void; onError?: (message: string) => void; exportFloorplan?: typeof exportPreparedFloorplan; renderPreview?: typeof renderRotatedPreview }`
  - `export function FloorplanPrepModal(props: FloorplanPrepModalProps)`
  - `export const PAGES_PER_BATCH = 8` (in `PdfPagePicker.tsx`)

- [ ] **Step 1: 실패하는 모달 DOM 테스트 `src/components/FloorplanPrepModal.test.tsx` 작성**

`createRoot` + `act` 패턴으로 아래 시나리오를 검증한다:
1. **다중 PDF(12쪽) 배치 페이징 & 캐시:**
   - `initialPage: null`, `pageCount: 12`로 마운트하면 `role="dialog"` `aria-modal="true"`와 `'1–8 / 12쪽'` 범위가 보이고 `renderThumbnail`이 1~8쪽만 호출된다(`이전` 비활성, `다음` 활성).
   - `'다음'` 클릭 시 `'9–12 / 12쪽'`으로 이동하며 9~12쪽만 추가 호출된다.
   - `'이전'`으로 돌아오면 1~8쪽은 캐시를 재사용해 `renderThumbnail`을 중복 호출하지 않는다.
2. **페이지 번호 직접 입력 `열기` & `다른 페이지` 복귀:**
   - `aria-label="페이지 번호"` 입력에 `'10'`을 넣고 `'열기'` 클릭 시 `renderPage(10)`이 호출되고 편집 단계(`'이 도면 사용'`, `'다른 페이지'`)로 전환된다.
   - `'다른 페이지'` 클릭 시 다시 페이지 선택 단계로 복귀한다.
3. **비동기 레이스 방어:**
   - 1배치 썸네일 로딩 중 `'다음'`을 눌러 2배치로 넘겼을 때, 뒤늦게 resolve된 1배치 응답이 현재 화면(9~12쪽)을 깨뜨리지 않는다.
4. **편집 단계 회전·자르기 초기화·적용·취소/`Esc`:**
   - 이미지 소스(`widthPx: 1600, heightPx: 800`)로 열면 페이지 선택 없이 바로 편집 단계가 보이고 `'다른 페이지'` 버튼은 보이지 않는다.
   - 초기 상태에서 `'영역 초기화'`는 `disabled === true`, 출력 크기 표시는 `'출력 1600 × 800px'`.
   - `'↻ 오른쪽 90°'` 클릭 시 출력 크기 표시가 `'출력 800 × 1600px'`로 바뀐다.
   - `'이 도면 사용'` 클릭 시 주입된 `exportFloorplan(source, 1600, 800, 90, FULL_CROP)`가 호출되고 반환값이 `onApply`로 전달된다.
   - `'취소'` 클릭 및 `window` `Escape` 키 입력 시 `onCancel`이 호출된다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx vitest run src/components/FloorplanPrepModal.test.tsx`
Expected: FAIL (`Cannot find module './FloorplanPrepModal'`)

- [ ] **Step 3: `src/components/PdfPagePicker.tsx` 구현**

- `PAGES_PER_BATCH = 8`.
- 상태: `batchIndex`(0부터), `thumbnails`(`Record<number, string>` — 세션 동안 유지되는 페이지별 썸네일 캐시), `jumpValue`(`string`), `busyPage`(`number | null`, 페이지 선택 로딩 중 중복 클릭 방지).
- `useEffect`에서 현재 배치 범위 `[start..end]` 중 캐시에 없는 페이지를 순차(`for ... await`)로 `session.renderThumbnail(pageNumber)` 호출. `cancelled` 플래그로 배치 변경·언마운트 시 진행 중 루프와 stale 상태 반영을 차단한다.
- 상단 컨트롤: `이전` 버튼, `` `${start}–${end} / ${pageCount}쪽` ``, `다음` 버튼, 그리고 페이지 번호 이동 `<form>`(`<input type="number" min={1} max={pageCount} aria-label="페이지 번호">` + `<button type="submit">열기</button>`). 범위 밖 숫자 제출 시 `Math.min(pageCount, Math.max(1, Math.trunc(num)))`로 보정 후 `onSelectPage(clamped)` 호출.
- 썸네일 그리드: 각 페이지는 `<button type="button" className="pdf-picker-card" disabled={busyPage !== null}>`로 렌더하고 로딩 완료 시 `<img src={url} alt={`${pageNumber}쪽 미리보기`} />`, 대기 중에는 플레이스홀더 + `${pageNumber}쪽` 표시.
- 하단 액션: `busyPage !== null`이면 `'페이지를 불러오는 중…'` 표시, `취소` 버튼.

- [ ] **Step 4: `src/components/CropEditor.tsx` 구현**

- Props: `source: CanvasImageSource`, `srcW: number`, `srcH: number`, `rotation: QuarterRotation`, `crop: NormalizedRect`, `canChangePage: boolean`, `onRotate: (delta: -90 | 90) => void`, `onCropChange: (next: NormalizedRect) => void`, `onResetCrop: () => void`, `onBackToPages?: () => void`, `onCancel: () => void`, `onApply: () => void`, `renderPreview?: typeof renderRotatedPreview`.
- 미리보기: `canvasRef`에 `useEffect`로 `(renderPreview ?? renderRotatedPreview)(canvas, source, srcW, srcH, rotation)` 실행. 뷰포트(`.crop-viewport`) 안에서 가로·세로(특히 90°/270° 세로 도면) 모두 넘치거나 찌그러지지 않도록 `ResizeObserver`로 가용 폭·높이를 측정해 `rotW / rotH` 비율에 정확히 맞는 픽셀 크기를 `.crop-stage`에 지정한다(측정 전 초기 폴백은 `aspectRatio: `${rotW} / ${rotH}``). 그 안에 `<canvas>`를 `width: 100%; height: 100%; display: block;`으로 채워 오버레이 좌표계와 1:1 일치시킨다.
- 오버레이: `.crop-overlay` 위에 4개 어두운 마스크 영역(상·하·좌·우)과 선택 사각 박스(`.crop-box`, 3×3 가이드선 포함)를 `%` 좌표(`left: ${crop.x * 100}%` 등)로 배치한다.
- Pointer Events 드래그:
  - 드래그 시작 상태 `dragRef = useRef<{ pointerId: number; handle: CropHandle; startX: number; startY: number; startCrop: NormalizedRect; rectW: number; rectH: number } | null>(null)`.
  - `.crop-box`(내부 이동, `handle: 'move'`)와 8개 핸들(`nw`, `ne`, `sw`, `se`, `n`, `s`, `w`, `e`)의 `onPointerDown`에서 `event.stopPropagation()`, `event.currentTarget.setPointerCapture?.(event.pointerId)` 호출 후 `.crop-stage.getBoundingClientRect()` 기준 정규화 델타 `(dx / rectW, dy / rectH)`로 `resizeCropRect` 결과를 `onCropChange`에 전달.
  - `onPointerUp` / `onPointerCancel`에서 `dragRef.current = null`.
- 액션 바:
  - `'↺ 왼쪽 90°'`, `'↻ 오른쪽 90°'`, `'영역 초기화'`(`disabled={isFullCrop(crop)}`), `canChangePage`일 때 `'다른 페이지'`, 예상 출력 크기 `` `출력 ${out.w} × ${out.h}px` ``(`computeOutputDimensions`), `'취소'`, `'이 도면 사용'`.

- [ ] **Step 5: `src/components/FloorplanPrepModal.tsx` 구현**

- `step`: `source.kind === 'image'` 또는 `source.initialPage !== null`이면 `'crop'`, 다중 PDF(`initialPage === null`)이면 `'select-page'`.
- `selectedPage`: `source.kind === 'pdf' ? source.initialPage : null`.
- `rotation`: `QuarterRotation`(초기 `0`), `crop`: `NormalizedRect`(초기 `FULL_CROP`).
- 회전 핸들러: `setRotation(r => rotateQuarter(r, delta))` + `setCrop(c => rotateCropRect(c, delta))`.
- PDF 페이지 선택 핸들러(`handleSelectPage(pageNumber)`): `pageSeqRef` 증가 + `busy` 표시 + `modalError` 초기화 → `source.session.renderPage(pageNumber)` 성공 시 최신 시퀀스인 경우에만 `selectedPage`, `rotation = 0`, `crop = FULL_CROP`, `step = 'crop'` 갱신. 실패 시 모달 내부 인라인 `role="alert"`(`modalError`)와 `onError?.(PDF_ERROR_MESSAGE)`를 설정하고 `busy` 해제.
- 키보드(`window` `keydown`):
  - `event.key === 'Escape'`: `event.preventDefault()`, `onCancel()`.
  - `step === 'crop' && event.key === 'Enter'`: 포커스 대상이 `BUTTON`, `INPUT`, `SELECT`, `TEXTAREA`, `A`가 아닐 때만 `event.preventDefault()` 후 `handleApply()` 실행.
- `handleApply`: 현재 활성 소스(`image.source` 또는 `selectedPage.canvas`)와 크기·`rotation`·`crop`으로 `(exportFloorplan ?? exportPreparedFloorplan)(...)`을 실행해 `onApply(prepared)` 호출. 예외 발생 시 모달 내부 `role="alert"`(`modalError`)를 표시하고 `onError?.(error.message)` 호출.

- [ ] **Step 6: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/components/FloorplanPrepModal.test.tsx; npm run lint`
Expected: PASS

- [ ] **Step 7: 커밋**

```sh
git add src/components/PdfPagePicker.tsx src/components/CropEditor.tsx src/components/FloorplanPrepModal.tsx src/components/FloorplanPrepModal.test.tsx
git commit -m "feat(ui): add FloorplanPrepModal with PDF page picker and crop editor"
```

---

### Task 5: `App.tsx` 통합 (드래그앤드롭 · 붙여넣기 · 모달 · 단축키 격리) 및 스타일

**Files:**
- Modify: `src/components/PlanCanvas.tsx:34`
- Modify: `src/App.tsx:1-360,382-486`
- Modify: `src/App.css:1-681`
- Test: `src/App.prep.test.tsx`

**Interfaces:**
- Consumes:
  - `classifyFloorplanFile`, `extractClipboardFile`, `hasDraggedFiles`, `isEditableEventTarget`, `UNSUPPORTED_FILE_MESSAGE` from `./floorplan/fileInput`
  - `loadImageFile` from `./floorplan/loadImage`
  - `openPdfSession` (동적 `import('./floorplan/pdfToImage')`)
  - `PreparedFloorplan` from `./floorplan/cropTransform`
  - `FloorplanPrepModal`, `PrepSource` from `./components/FloorplanPrepModal`
- Produces:
  - `App`에서 파일 선택·드래그앤드롭·`paste` → `FloorplanPrepModal` → `setFloorplan` 전체 사용자 흐름 완성

- [ ] **Step 1: 실패하는 통합 테스트 `src/App.prep.test.tsx` 작성**

`createRoot` + `act` 패턴과 모듈 모킹(`loadImageFile`, `openPdfSession`, `exportPreparedFloorplan`, `renderRotatedPreview`)으로 아래 6개 시나리오를 검증한다:
1. **이미지 업로드 → 모달 열림 → 취소 시 기존 평면도·축척·가구 비파괴 보존 + `cleanup()` 호출:**
   - 기존 평면도·축척(`pxPerCm: 2`)·가구 1개가 저장된 상태에서 이미지 파일 업로드 → `'도면 준비'` 모달 표시 → `'취소'` 클릭 → 모달 닫힘, `cleanup()` 호출, 기존 가구 및 평면도 유지.
2. **이미지 업로드 → `'이 도면 사용'` 확정 시 `setFloorplan` 반영 + `cleanup()` 호출 + 모달 닫힘:**
   - `exportPreparedFloorplan` 반환값(`dataUrl`, `widthPx`, `heightPx`)이 `localStorage`에 저장되고 축척이 초기화(`pxPerCm: null`)되며 모달이 닫힌다.
3. **1쪽 PDF는 바로 편집 단계, 다중 PDF(3쪽)는 페이지 선택 단계로 열리고 취소 시 `session.destroy()` 호출.**
4. **클립보드 붙여넣기(`window` `paste`):**
   - 이미지 파일이 들어 있는 `paste` 이벤트 → 모달 열림.
   - `<input>` 포커스 대상에서 발생한 `paste` → 무시(`loadImageFile` 미호출).
   - 텍스트만 있는 `paste` → 무시 및 오류 문구 없음.
   - 미지원 파일만 있는 `paste` → `'지원하지 않는 파일 형식입니다.'` 상태 문구 표시.
5. **드래그앤드롭:**
   - `.app`에 `dragenter`/`dragover`(`types: ['Files']`) 발생 시 `'평면도 이미지 또는 PDF를 놓아 주세요'` 오버레이 표시, `drop` 시 오버레이 사라지고 첫 번째 파일로 모달 진입.
6. **모달 열림 중 전역 단축키 격리:**
   - 가구가 선택된 상태에서 모달을 연 뒤 `R`, `Delete`, `Backspace` 키 이벤트를 보내도 가구가 회전·삭제되지 않는다.
   - `Escape` 키를 보내면 뒤쪽 `calibrate` 모드는 유지된 채 모달만 닫힌다.

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `npx vitest run src/App.prep.test.tsx`
Expected: FAIL

- [ ] **Step 3: `src/components/PlanCanvas.tsx` 안내 문구 갱신**

`EMPTY_MESSAGE`를 `'평면도 이미지나 PDF를 올리거나 끌어다 놓으세요. (붙여넣기 가능)'`으로 변경한다.

- [ ] **Step 4: `src/App.tsx` 통합 구현**

- `prepSource` 상태(`PrepSource | null`)와 최신 세션 정리용 `prepSourceRef` 추가.
- `disposePrepSource(source: PrepSource | null)`: `image`면 `source.image.cleanup()`, `pdf`면 `void source.session.destroy()`.
- 언마운트 `useEffect`에서 `disposePrepSource(prepSourceRef.current)` 호출.
- `handleFile(file: File)`:
  - `const seq = ++uploadSeqRef.current`
  - `const kind = classifyFloorplanFile(file)`: `'unsupported'`면 `setStatus(UNSUPPORTED_FILE_MESSAGE)` 후 return(기존 평면도·모달 유지).
  - `setStatus(LOADING_STATUS)`
  - `kind === 'pdf'`면 동적 `import('./floorplan/pdfToImage')`로 `openPdfSession(file)`:
    - `session.pageCount === 1`이면 즉시 `initialPage = await session.renderPage(1)`, 2쪽 이상이면 `initialPage = null`.
    - 도중에 `seq !== uploadSeqRef.current`가 되었으면 즉시 `await session.destroy()` 후 return.
    - 실패 시 `session`이 열렸다면 `destroy()` 후 오류 문구 표시.
  - `kind === 'image'`면 `loadImageFile(file)`:
    - 도중에 `seq !== uploadSeqRef.current`가 되었으면 즉시 `loaded.cleanup()` 후 return.
  - 성공 시 이전 `prepSourceRef.current`를 정리하고 새 `prepSource`를 설정하며 `setStatus('')`.
- `handleApplyPrepared(prepared: PreparedFloorplan)`:
  - `invalidateAutoScale()`
  - `dispatch({ type: 'setFloorplan', imageDataUrl: prepared.dataUrl, widthPx: prepared.widthPx, heightPx: prepared.heightPx })`
  - `setMode('edit')`, `setSegment(EMPTY_SEGMENT)`, `setLengthValue('')`, `setStatus('')`
  - 현재 `prepSource` 정리 후 `null`로 닫기.
- `handleCancelPrep()`:
  - `uploadSeqRef.current += 1` (진행 중 로딩 무시), 현재 `prepSource` 정리 후 `null`, `setStatus('')`.
- `window` `paste` `useEffect`:
  - `prepSource !== null`이거나 `isEditableEventTarget(event.target)`이면 return.
  - `extractClipboardFile(event.clipboardData)`가 `'file'`이면 `event.preventDefault(); void handleFile(extracted.file)`, `'unsupported'`이면 `event.preventDefault(); setStatus(UNSUPPORTED_FILE_MESSAGE)`.
- `.app` 드래그앤드롭 핸들러(`dragDepthRef`, `draggingFiles` 상태):
  - `onDragEnter`: `hasDraggedFiles(event.dataTransfer)`일 때만 `dragDepthRef.current += 1`; `prepSource === null`일 때 `setDraggingFiles(true)`.
  - `onDragOver`: `hasDraggedFiles(event.dataTransfer)`일 때 `event.preventDefault()`(모달 열림 여부와 무관하게 브라우저 기본 파일 열기 차단).
  - `onDragLeave`: `dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)`; 0이 되면 `setDraggingFiles(false)`.
  - `onDrop`: `dragDepthRef.current = 0; setDraggingFiles(false)`. `hasDraggedFiles`이면 `event.preventDefault()`. `prepSource === null`이고 `event.dataTransfer.files[0]`이 있으면 `void handleFile(file)`.
- 기존 `window` `keydown` `useEffect`: 맨 앞에 `if (prepSource !== null) return` 가드를 추가하고 의존성 배열에 `prepSource` 포함.
- JSX에 `draggingFiles && prepSource === null && <div className="drop-overlay" ...>` 및 `prepSource !== null && <FloorplanPrepModal ... />` 렌더.

- [ ] **Step 5: `src/App.css` 스타일 추가**

기존 디자인 토큰(`--surface`, `--border`, `--text`, `--text-muted`, `--accent`, `--accent-bg`, `44px` 터치 영역, `env(safe-area-inset-*)`)을 따라 아래 스타일을 추가한다:
- `.drop-overlay`: `position: fixed; inset: 0; z-index: 40; pointer-events: none;`, 반투명 배경 + 점선 보라 테두리 카드.
- `.prep-modal-backdrop` / `.prep-modal`: `position: fixed; inset: 0; z-index: 50;`, 데스크톱은 중앙 다이얼로그(`max-width: 960px; max-height: 92svh`), 모바일(`< 768px`)은 전체 화면(`width: 100%; height: 100svh; border-radius: 0;`), 안전영역 패딩 반영, 가로 스크롤 없음.
- `.pdf-picker-grid`: CSS Grid (`repeat(4, minmax(0, 1fr))`, `<= 767px` 3열, `<= 480px` 2열), 썸네일 카드 종횡비 플레이스홀더, 페이지 이동 폼 및 버튼 `min-height: 44px`.
- `.crop-stage`: `position: relative; max-width: 100%; max-height: 100%; margin: auto; touch-action: none; user-select: none;`.
- `.crop-mask`: `rgba(15, 23, 42, 0.55)`.
- `.crop-box`: `border: 2px solid var(--accent)`, 내부 3×3 얇은 선(`rgba(255, 255, 255, 0.45)`).
- `.crop-handle`: 각 모서리·변 중앙에 `width: 44px; height: 44px; transform: translate(-50%, -50%)` 히트 박스 + `::after`로 시각적 흰 점/보라 테두리 핸들 렌더.
- `.prep-modal-actions`: `flex-wrap: wrap; gap: 8px;`, 모든 버튼 `min-width: 44px; min-height: 44px;`, Primary(`이 도면 사용`)는 `background: var(--accent); color: #ffffff;`.

- [ ] **Step 6: 전체 테스트 · 린트 · 빌드 검증**

Run: `npm test; npm run lint; npm run build`
Expected:
- 모든 Vitest 테스트 통과(기존 테스트 + 신규 `fileInput`, `cropTransform`, `loadImage`, `pdfToImage`, `FloorplanPrepModal`, `App.prep` 테스트)
- `oxlint` 0 errors, 0 warnings
- `tsc -b && vite build` 성공 및 `dist/` 생성(`pdfjs-dist`는 여전히 분리된 지연 청크로 빌드됨)

- [ ] **Step 7: 커밋**

```sh
git add src/components/PlanCanvas.tsx src/App.tsx src/App.css src/App.prep.test.tsx
git commit -m "feat(app): wire floorplan prep modal, drag-drop, and clipboard paste"
```
