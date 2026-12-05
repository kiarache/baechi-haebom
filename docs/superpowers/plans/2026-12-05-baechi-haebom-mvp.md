# 배치해봄 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 사용자가 올린 LH 임대주택 평면도(이미지/PDF) 위에 실제 cm 크기의 가구를 배치·회전·저장·PNG 내보내기 할 수 있는 정적 웹앱을 만든다.

**Architecture:** 서버 없는 단일 페이지 앱. 상태는 순수 함수 reducer(`projectReducer`) 하나가 소유하고, 모든 길이·위치는 cm로 저장한다. 화면 픽셀은 `pxPerCm` 하나로만 변환한다. 캔버스는 react-konva, PDF는 pdfjs-dist로 첫 페이지를 이미지로 바꾼 뒤 같은 경로를 탄다.

**Tech Stack:** Vite(react-ts 템플릿), React, TypeScript, react-konva + konva, pdfjs-dist, Vitest + jsdom.

**Spec:** https://claude.ai/artifact/HvCQNHyydwQ3R7tuDjTHNt (배치해봄 — LH 임대주택 가구 배치 시뮬레이터 계획)

## Global Constraints

- 서버·로그인·외부 API 없음. 모든 데이터는 브라우저 안에만 있다.
- 길이·위치 단위는 cm(number). 픽셀 값은 저장하지 않는다(평면도 이미지의 `pxPerCm` 제외).
- 가구 좌표 `xCm`, `yCm`는 **가구 중심점**, 평면도 이미지 좌상단 기준.
- 회전은 `0 | 90 | 180 | 270`만 허용.
- 평면도 이미지는 긴 변 최대 `2000`px로 축소하고 JPEG 품질 `0.85`로 저장(PNG base64는 localStorage 약 5MB 한도를 넘기 쉬움).
- localStorage 키: `baechi-haebom:project:v1`.
- 앱 이름 "배치해봄". LH 로고 사용 금지. 화면 하단 고정 문구(정확히): `LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`
- PNG 내보내기: `stage.toDataURL({ pixelRatio: Math.max(1, 1 / view) })` (화면 크기와 관계없이 원본 해상도), 파일명 `baechi-haebom.png`.
- 모바일 폭 360px에서 가로 스크롤 없이 동작.

## Review Focus

1. 축척 입력이 0·음수·빈 값이거나 두 점이 같은 위치 → 저장하지 않고 오류 문구 표시 (Task 2, Task 9).
2. localStorage 쓰기 실패(용량 초과, 사생활 보호 모드) → 앱이 죽지 않고 "저장 실패" 표시 (Task 5).
3. 저장된 JSON이 깨졌거나 버전이 다르거나 가구 요소 하나라도 형식이 틀림 → 빈 프로젝트로 시작 (Task 5).
4. 이미지·PDF가 아닌 파일, 암호 걸린/깨진 PDF → 오류 문구, 기존 평면도 유지 (Task 6, Task 7).
5. 축척을 다시 맞춘 경우 → 가구 cm 값은 그대로, 화면 크기만 바뀜 (Task 4).

---

## File Structure

| 파일 | 책임 |
| --- | --- |
| `src/model/types.ts` | `Project`, `Floorplan`, `Item`, `Rotation`, `Point` 타입 |
| `src/model/scale.ts` | 축척 계산, cm↔px 변환 |
| `src/model/presets.ts` | 기본 가구 프리셋 목록 |
| `src/model/items.ts` | 가구 생성·회전·복제·점유 치수 |
| `src/state/projectReducer.ts` | 모든 상태 변경 (순수 함수) |
| `src/storage/projectStore.ts` | localStorage 저장/불러오기 |
| `src/floorplan/loadImage.ts` | 이미지 파일 → 축소된 dataURL |
| `src/floorplan/pdfToImage.ts` | PDF 첫 페이지 → dataURL |
| `src/components/PlanCanvas.tsx` | Konva Stage: 평면도, 가구, 축척 클릭 |
| `src/components/FurniturePanel.tsx` | 프리셋/직접 입력으로 가구 추가 |
| `src/components/ItemToolbar.tsx` | 선택 가구 회전·복제·삭제 |
| `src/components/TopBar.tsx` | 업로드, 축척 모드, 저장, 내보내기 |
| `src/App.tsx` | reducer 연결, 레이아웃, 자동 저장 |
| `src/App.css` | 레이아웃(데스크톱 3영역, 모바일 하단 시트) |

테스트는 같은 폴더에 `*.test.ts`.

---

### Task 1: 프로젝트 골격과 테스트 실행 환경

**Files:**
- Create: Vite `react-ts` 템플릿 전체 (저장소 루트)
- Modify: `vite.config.ts`
- Test: `src/sanity.test.ts`

**Interfaces:**
- Produces: `npm run dev`, `npm run build`, `npm test` 명령

- [ ] **Step 1: 저장소 루트에 Vite 생성**

Run: `npm create vite@latest . -- --template react-ts` (빈 폴더가 아니라는 질문이 나오면 기존 파일 유지 선택) 후 `npm install`
Expected: `package.json`, `src/main.tsx` 생성, 설치 오류 없음

- [ ] **Step 2: 의존성 추가**

Run: `npm install konva react-konva pdfjs-dist` 그리고 `npm install -D vitest jsdom`
Expected: 설치 성공

- [ ] **Step 3: Vitest 설정**

`vite.config.ts` 맨 위에 `/// <reference types="vitest/config" />`, `defineConfig`에 `test: { environment: 'jsdom' }` 추가. `package.json` scripts에 `"test": "vitest run"`.

- [ ] **Step 4: 실패하는 sanity 테스트 작성 후 통과 확인**

```ts
import { expect, test } from 'vitest'
test('jsdom 환경', () => { expect(typeof window.localStorage).toBe('object') })
```

Run: `npm test`
Expected: 1 passed

- [ ] **Step 5: 템플릿 데모 코드 정리**

`src/App.tsx`를 `<h1>배치해봄</h1>`만 렌더하도록 줄이고 템플릿 로고/카운터 삭제. `index.html`의 `<title>`을 `배치해봄`, `<html lang="ko">`.
Run: `npm run build`
Expected: 오류 없이 `dist/` 생성

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "chore: scaffold vite react-ts with vitest"
```

---

### Task 2: 타입과 축척 계산

**Files:**
- Create: `src/model/types.ts`, `src/model/scale.ts`
- Test: `src/model/scale.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Point = { x: number; y: number }            // 이미지 px
  type Rotation = 0 | 90 | 180 | 270
  type Item = { id: string; name: string; wCm: number; dCm: number; xCm: number; yCm: number; rotation: Rotation }
  type Floorplan = { imageDataUrl: string; widthPx: number; heightPx: number; pxPerCm: number | null }
  type Project = { version: 1; floorplan: Floorplan | null; items: Item[] }
  function computePxPerCm(a: Point, b: Point, lengthCm: number): number   // 잘못된 입력은 throw RangeError
  function cmToPx(cm: number, pxPerCm: number): number
  function pxToCm(px: number, pxPerCm: number): number
  ```

- [ ] **Step 1: 실패 테스트 작성**

```ts
test('수평 330px 선분이 330cm면 1px/cm', () => {
  expect(computePxPerCm({ x: 0, y: 0 }, { x: 330, y: 0 }, 330)).toBe(1)
})
test('대각선 거리 사용 (3-4-5)', () => {
  expect(computePxPerCm({ x: 0, y: 0 }, { x: 300, y: 400 }, 250)).toBe(2)
})
test.each([0, -10, NaN, Infinity])('길이 %s 는 RangeError', (len) => {
  expect(() => computePxPerCm({ x: 0, y: 0 }, { x: 10, y: 0 }, len)).toThrow(RangeError)
})
test('두 점이 같으면 RangeError', () => {
  expect(() => computePxPerCm({ x: 5, y: 5 }, { x: 5, y: 5 }, 100)).toThrow(RangeError)
})
test('좌표가 NaN이면 RangeError', () => {
  expect(() => computePxPerCm({ x: NaN, y: 0 }, { x: 10, y: 0 }, 100)).toThrow(RangeError)
})
test('cm↔px 왕복', () => {
  expect(pxToCm(cmToPx(123, 2.4), 2.4)).toBeCloseTo(123)
})
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/model/scale.test.ts` / Expected: FAIL (모듈 없음)

- [ ] **Step 3: 구현** — `types.ts`에 위 타입, `scale.ts`에 세 함수. 거리는 `Math.hypot`. 거리가 유한한 양수가 아니거나(같은 점·NaN 좌표) `lengthCm`이 유한한 양수가 아니면 `RangeError`.

- [ ] **Step 4: 통과 확인** — 같은 명령 / Expected: 9 passed

- [ ] **Step 5: Commit** — `git commit -am "feat: scale calculation"` (새 파일은 `git add src/model` 먼저)

---

### Task 3: 가구 프리셋과 가구 조작 함수

**Files:**
- Create: `src/model/presets.ts`, `src/model/items.ts`
- Test: `src/model/items.test.ts`

**Interfaces:**
- Consumes: `Item`, `Rotation` (Task 2)
- Produces:
  ```ts
  type Preset = { key: string; name: string; wCm: number; dCm: number }
  const FURNITURE_PRESETS: Preset[]
  function createItem(spec: { name: string; wCm: number; dCm: number }, at: { xCm: number; yCm: number }): Item  // rotation 0, id = newId()
  function newId(): string  // crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}` — randomUUID는 https/localhost에서만 있음(LAN http 접속 대비)
  function rotateItem(item: Item): Item            // +90, 270 → 0
  function duplicateItem(item: Item): Item         // 새 id, 위치 +20cm/+20cm
  function footprintCm(item: Item): { w: number; d: number }  // 90/270이면 w,d 교환
  function isValidSize(wCm: number, dCm: number): boolean      // 1 이상 1000 이하 유한수
  ```

프리셋 값(spec 예시값, cm):

| key | name | wCm | dCm |
| --- | --- | --- | --- |
| single-bed | 싱글 침대 | 100 | 200 |
| queen-bed | 퀸 침대 | 150 | 200 |
| desk | 책상 | 120 | 60 |
| fridge-2door | 양문형 냉장고 | 90 | 90 |
| washer | 세탁기 | 60 | 65 |

- [ ] **Step 1: 실패 테스트 작성**

```ts
test('프리셋 5개, 모두 유효 크기', () => {
  expect(FURNITURE_PRESETS).toHaveLength(5)
  FURNITURE_PRESETS.forEach(p => expect(isValidSize(p.wCm, p.dCm)).toBe(true))
})
test('회전 순환', () => {
  let it = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 0, yCm: 0 })
  const seen = [0, 90, 180, 270, 0].map(() => { const r = it.rotation; it = rotateItem(it); return r })
  expect(seen).toEqual([0, 90, 180, 270, 0])
})
test('90도면 점유 치수 교환', () => {
  const it = rotateItem(createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 0, yCm: 0 }))
  expect(footprintCm(it)).toEqual({ w: 60, d: 120 })
})
test('복제는 새 id, 20cm 이동', () => {
  const a = createItem({ name: 'x', wCm: 10, dCm: 10 }, { xCm: 100, yCm: 100 })
  const b = duplicateItem(a)
  expect(b.id).not.toBe(a.id)
  expect([b.xCm, b.yCm]).toEqual([120, 120])
})
test.each([[0, 10], [10, -1], [1001, 10], [NaN, 10]])('크기 %s×%s 무효', (w, d) => {
  expect(isValidSize(w, d)).toBe(false)
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/model/items.test.ts` / FAIL
- [ ] **Step 3: 구현** — 위 시그니처대로. 입력 객체는 변경하지 않고 새 객체 반환.
- [ ] **Step 4: 통과 확인** — 같은 명령 / 모두 PASS
- [ ] **Step 5: Commit** — `git add src/model && git commit -m "feat: furniture presets and item ops"`

---

### Task 4: 상태 reducer

**Files:**
- Create: `src/state/projectReducer.ts`
- Test: `src/state/projectReducer.test.ts`

**Interfaces:**
- Consumes: Task 2·3 전부
- Produces:
  ```ts
  type State = { project: Project; selectedId: string | null }
  type Action =
    | { type: 'setFloorplan'; imageDataUrl: string; widthPx: number; heightPx: number }  // pxPerCm=null, items 유지
    | { type: 'setScale'; pxPerCm: number }
    | { type: 'addItem'; item: Item }          // 추가 후 선택
    | { type: 'moveItem'; id: string; xCm: number; yCm: number }
    | { type: 'rotateItem'; id: string }
    | { type: 'duplicateItem'; id: string }     // 복제본 선택
    | { type: 'deleteItem'; id: string }        // 선택 해제
    | { type: 'select'; id: string | null }
    | { type: 'load'; project: Project }        // selectedId=null
  const initialState: State   // { project: { version: 1, floorplan: null, items: [] }, selectedId: null }
  function projectReducer(state: State, action: Action): State
  ```

- [ ] **Step 1: 실패 테스트 작성**

```ts
const withPlan = projectReducer(initialState, { type: 'setFloorplan', imageDataUrl: 'data:x', widthPx: 800, heightPx: 600 })
test('평면도 설정 시 축척 초기화', () => {
  expect(withPlan.project.floorplan?.pxPerCm).toBeNull()
})
test('축척 재설정해도 가구 cm 유지', () => {
  const item = createItem({ name: '책상', wCm: 120, dCm: 60 }, { xCm: 50, yCm: 50 })
  let s = projectReducer(withPlan, { type: 'setScale', pxPerCm: 2 })
  s = projectReducer(s, { type: 'addItem', item })
  s = projectReducer(s, { type: 'setScale', pxPerCm: 3 })
  expect(s.project.items[0]).toEqual(item)
  expect(s.project.floorplan?.pxPerCm).toBe(3)
})
test('추가하면 선택, 삭제하면 해제', () => {
  const item = createItem({ name: 'a', wCm: 10, dCm: 10 }, { xCm: 0, yCm: 0 })
  let s = projectReducer(withPlan, { type: 'addItem', item })
  expect(s.selectedId).toBe(item.id)
  s = projectReducer(s, { type: 'deleteItem', id: item.id })
  expect(s.selectedId).toBeNull()
  expect(s.project.items).toHaveLength(0)
})
test('없는 id 조작은 상태 그대로', () => {
  expect(projectReducer(withPlan, { type: 'rotateItem', id: 'nope' })).toBe(withPlan)
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/state` / FAIL
- [ ] **Step 3: 구현** — `switch(action.type)`. 대상 id가 없으면 `state` 그대로 반환. 회전·복제는 Task 3 함수 사용.
- [ ] **Step 4: 통과 확인** — PASS
- [ ] **Step 5: Commit** — `git add src/state && git commit -m "feat: project reducer"`

---

### Task 5: 브라우저 저장소

**Files:**
- Create: `src/storage/projectStore.ts`
- Test: `src/storage/projectStore.test.ts`

**Interfaces:**
- Consumes: `Project` (Task 2)
- Produces:
  ```ts
  const STORAGE_KEY = 'baechi-haebom:project:v1'
  function saveProject(p: Project): { ok: true } | { ok: false; reason: 'quota' | 'unavailable' }
  function loadProject(): Project | null   // 없음·깨진 JSON·version≠1·형식 오류 → null
  ```

- [ ] **Step 1: 실패 테스트 작성**

```ts
beforeEach(() => localStorage.clear())
const p: Project = { version: 1, floorplan: null, items: [] }
test('저장 후 불러오기', () => { expect(saveProject(p)).toEqual({ ok: true }); expect(loadProject()).toEqual(p) })
test('비어 있으면 null', () => { expect(loadProject()).toBeNull() })
test('깨진 JSON은 null', () => { localStorage.setItem(STORAGE_KEY, '{oops'); expect(loadProject()).toBeNull() })
test('버전 다르면 null', () => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, version: 2 })); expect(loadProject()).toBeNull() })
test('items가 배열이 아니면 null', () => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, items: 'x' })); expect(loadProject()).toBeNull() })
test('가구 요소가 깨졌으면 null', () => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, items: [{}] })); expect(loadProject()).toBeNull() })
test('회전값이 45면 null', () => {
  const bad = { id: 'a', name: 'x', wCm: 10, dCm: 10, xCm: 0, yCm: 0, rotation: 45 }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...p, items: [bad] })); expect(loadProject()).toBeNull()
})
test('용량 초과는 quota', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  expect(saveProject(p)).toEqual({ ok: false, reason: 'quota' })
  vi.restoreAllMocks()
})
test('기타 예외는 unavailable', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
  expect(saveProject(p)).toEqual({ ok: false, reason: 'unavailable' })
  vi.restoreAllMocks()
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/storage` / FAIL
- [ ] **Step 3: 구현** — 모든 localStorage 접근을 try/catch. 형식 검사: `version === 1 && Array.isArray(items) && (floorplan === null || typeof floorplan.imageDataUrl === 'string')` 그리고 모든 item이 `typeof id === 'string'`, `typeof name === 'string'`, `wCm/dCm/xCm/yCm`이 `Number.isFinite`, `rotation`이 `0|90|180|270` 중 하나.
- [ ] **Step 4: 통과 확인** — PASS
- [ ] **Step 5: Commit** — `git add src/storage && git commit -m "feat: local project storage"`

---

### Task 6: 이미지 평면도 불러오기

**Files:**
- Create: `src/floorplan/loadImage.ts`
- Test: `src/floorplan/loadImage.test.ts`

**Interfaces:**
- Produces:
  ```ts
  const MAX_SIDE_PX = 2000
  function fitWithin(w: number, h: number, max: number): { w: number; h: number }   // 비율 유지, 확대 안 함, 정수 반올림
  function imageFileToDataUrl(file: File): Promise<{ dataUrl: string; widthPx: number; heightPx: number }>
  // file.type이 image/png|image/jpeg|image/webp 아니면 reject(new Error('지원하지 않는 파일 형식입니다.'))
  function canvasToFloorplan(src: CanvasImageSource, w: number, h: number): { dataUrl: string; widthPx: number; heightPx: number }
  // fitWithin 적용 후 canvas를 흰색으로 채우고 그린 뒤 toDataURL('image/jpeg', 0.85) — 투명 PDF 배경이 검게 나오지 않도록 흰 배경 먼저
  ```

- [ ] **Step 1: 실패 테스트 작성**

```ts
test('큰 가로 이미지 축소', () => { expect(fitWithin(4000, 3000, 2000)).toEqual({ w: 2000, h: 1500 }) })
test('큰 세로 이미지 축소', () => { expect(fitWithin(1000, 5000, 2000)).toEqual({ w: 400, h: 2000 }) })
test('작은 이미지는 그대로', () => { expect(fitWithin(800, 600, 2000)).toEqual({ w: 800, h: 600 }) })
test('지원하지 않는 형식 거부', async () => {
  await expect(imageFileToDataUrl(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow('지원하지 않는 파일 형식입니다.')
})
```

- [ ] **Step 2: 실패 확인** — `npx vitest run src/floorplan` / FAIL
- [ ] **Step 3: 구현** — `imageFileToDataUrl`은 `URL.createObjectURL` → `HTMLImageElement.decode()` → `canvasToFloorplan` → `URL.revokeObjectURL`. (jsdom에는 canvas가 없으므로 이 경로는 Task 8 수동 확인으로 검증)
- [ ] **Step 4: 통과 확인** — PASS
- [ ] **Step 5: Commit** — `git add src/floorplan && git commit -m "feat: image floorplan loading with downscale"`

---

### Task 7: PDF 평면도 불러오기

**Files:**
- Create: `src/floorplan/pdfToImage.ts`

**Interfaces:**
- Consumes: `canvasToFloorplan` (Task 6)
- Produces:
  ```ts
  function pdfFileToDataUrl(file: File): Promise<{ dataUrl: string; widthPx: number; heightPx: number }>
  // 실패 시 reject(new Error('PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'))
  ```

- [ ] **Step 1: 워커 설정** — 파일 상단:
  ```ts
  import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
  import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
  GlobalWorkerOptions.workerSrc = workerUrl
  ```
  설치된 pdfjs-dist의 `build/` 폴더에 해당 파일명이 있는지 `ls node_modules/pdfjs-dist/build` 로 먼저 확인하고, 이름이 다르면 그 이름을 쓴다.
- [ ] **Step 2: 구현** — `new Uint8Array(await file.arrayBuffer())`를 `getDocument({ data })`에 전달 → `getPage(1)` → `getViewport({ scale: 2 })` → 캔버스에 `page.render({ canvasContext, viewport }).promise` → `canvasToFloorplan(canvas, w, h)`. 마지막에 `loadingTask.destroy()`. 모든 예외는 위 한국어 Error로 변환.
- [ ] **Step 3: 빌드 확인** — Run: `npm run build` / Expected: 오류 없음, `dist/assets/`에 pdf.worker 파일 존재
- [ ] **Step 4: Commit** — `git add src/floorplan && git commit -m "feat: pdf first page to floorplan image"`

(브라우저 동작은 Task 8 수동 확인 목록에서 검증)

---

### Task 8: 평면도 캔버스와 업로드 연결

**Files:**
- Create: `src/components/PlanCanvas.tsx`, `src/components/TopBar.tsx`
- Modify: `src/App.tsx`, `src/App.css`

**Interfaces:**
- Consumes: `projectReducer`, `imageFileToDataUrl`, `pdfFileToDataUrl`, `cmToPx`, `pxToCm`, `footprintCm`
- Produces:
  ```ts
  type PlanCanvasProps = {
    state: State; dispatch: (a: Action) => void
    mode: 'edit' | 'calibrate' | 'measure'
    onTwoPoints?: (a: Point, b: Point) => void   // calibrate·measure 공용, 이미지 px 좌표
    stageRef: React.RefObject<Konva.Stage | null>
    onViewChange?: (view: number) => void        // PNG 내보내기 pixelRatio 계산용 (Task 11)
  }
  type TopBarProps = { onFile: (f: File) => void; onCalibrate: () => void; onSave: () => void; onExport: () => void; status: string }
  ```

- [ ] **Step 1: App 연결** — `useReducer(projectReducer, initialState)`. `TopBar`의 `<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf">`. PDF면 `pdfFileToDataUrl`, 아니면 `imageFileToDataUrl` → `setFloorplan`. 실패 시 `status`에 Error 메시지, 기존 평면도 유지.
- [ ] **Step 2: PlanCanvas 렌더** — 컨테이너 폭은 마운트 후 측정하고 `ResizeObserver`로 갱신(state). 폭이 0이면 Stage를 그리지 않음. Stage 크기 = 컨테이너 폭, 높이는 이미지 비율. 표시 배율 `view = 컨테이너폭 / widthPx`로 Stage에 `scaleX/scaleY` 적용(가구 좌표는 이미지 px 기준 유지), view가 바뀌면 `onViewChange`. 평면도 dataURL은 `new window.Image()`에 넣고 `onload` 후 state에 담아 `<Image image={...}>`로 전달(새 의존성 없이). 순서: `<Image>` → 가구 `<Group>`들.
- [ ] **Step 3: 가구 그리기** — 가구 하나 = `<Group x={cmToPx(xCm)} y={cmToPx(yCm)} rotation={rotation} draggable={mode === 'edit'}>` 안에 `<Rect>`(폭 `cmToPx(wCm)`, 높이 `cmToPx(dCm)`, `offsetX/offsetY`를 절반으로 해 중심 회전)와 이름·`{wCm}×{dCm}` `<Text>`. 선택 시 stroke 강조. `onDragEnd`에서 `pxToCm`으로 `moveItem`. `onClick`·`onTap` → `select`(edit 모드에서만). 클릭 대상이 Stage 자체이거나 평면도 `<Image>`이면 `select null`. `pxPerCm === null`이면 가구를 그리지 않고 "먼저 축척을 맞춰 주세요" 표시.
- [ ] **Step 4: 하단 고정 문구** — Global Constraints의 문구를 그대로.
- [ ] **Step 5: 수동 확인** — Run: `npm run dev`
  - PNG 업로드 → 평면도 보임
  - 4000px 이상 이미지 → 정상 표시 (축소됨)
  - 창 크기 변경·모바일 가로/세로 회전 → 평면도와 가구가 함께 비율 유지
  - LH 공고 PDF 업로드 → 첫 페이지 보임
  - .txt 업로드 → "지원하지 않는 파일 형식입니다." 표시, 기존 평면도 유지
  - 암호 PDF 또는 확장자만 바꾼 파일 → PDF 오류 문구
- [ ] **Step 6: 테스트·빌드** — `npm test && npm run build` / 모두 통과
- [ ] **Step 7: Commit** — `git add src && git commit -m "feat: floorplan canvas and upload"`

---

### Task 9: 축척 보정 UI와 치수 확인

**Files:**
- Modify: `src/components/PlanCanvas.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: `computePxPerCm` (Task 2), `PlanCanvasProps.mode/onTwoPoints` (Task 8)

- [ ] **Step 1: 두 점 찍기** — `mode`가 `calibrate` 또는 `measure`일 때 Stage `onClick`/`onTap` 두 번으로 점 2개(이미지 px 좌표 = `stage.getPointerPosition()` ÷ view; Konva 포인터 좌표는 Stage scale을 반영하지 않음). 첫 점 후 점과 선 표시. 두 번째 점에서 `onTwoPoints` 호출. 이 모드에서는 가구 드래그·선택 비활성(Task 8 Step 3).
- [ ] **Step 2: 길이 입력** — App에서 `<input type="number" inputMode="decimal">` 폼(단위 선택 cm/mm, mm면 ÷10). 확인 시 `computePxPerCm` 호출, `RangeError`면 "길이는 0보다 커야 하고 두 점은 달라야 합니다." 표시하고 저장 안 함. 성공 시 `setScale`, 모드 `edit`.
- [ ] **Step 3: 치수 확인 도구** — 축척이 있을 때 `mode = 'measure'`: 두 점 클릭 → `pxToCm(거리)`를 `소수 첫째 자리 cm`로 표시. 저장하지 않음.
- [ ] **Step 4: 수동 확인** — 평면도의 3,300mm 벽으로 보정 → 다른 치수 벽을 재서 표기값과 비교(오차 기록). 길이 0, 빈 값, 같은 점 두 번 → 오류 문구.
- [ ] **Step 5: Commit** — `git commit -am "feat: scale calibration and measure tool"`

**게이트:** 실제 LH 평면도 3장으로 Step 4를 통과해야 Task 10 진행. 오차가 크면 세로 선분 보정 추가를 별도 작업으로 등록.

---

### Task 10: 가구 추가·편집 UI

**Files:**
- Create: `src/components/FurniturePanel.tsx`, `src/components/ItemToolbar.tsx`
- Modify: `src/App.tsx`, `src/App.css`

**Interfaces:**
- Consumes: `FURNITURE_PRESETS`, `createItem`, `isValidSize`, reducer 액션
- Produces:
  ```ts
  type FurniturePanelProps = { onAdd: (spec: { name: string; wCm: number; dCm: number }) => void; disabled: boolean }
  type ItemToolbarProps = { item: Item; onRotate: () => void; onDuplicate: () => void; onDelete: () => void }
  ```

- [ ] **Step 1: 프리셋 목록** — 버튼마다 `이름 가로×세로cm`. 클릭 → 평면도 중앙(`widthPx/2`, `heightPx/2`를 cm로)에 `createItem` → `addItem`. 축척 없으면 `disabled`.
- [ ] **Step 2: 직접 입력** — 이름, 가로cm, 세로cm. `isValidSize` false면 "1~1000cm 사이로 입력해 주세요." 표시, 추가 안 함.
- [ ] **Step 3: 선택 툴바** — 선택 가구가 있을 때 회전(90°)·복제·삭제 버튼과 `footprintCm` 표시. 키보드: `R` 회전, `Delete`/`Backspace` 삭제 (input 포커스 중엔 무시).
- [ ] **Step 4: 수동 확인** — 침대 추가→드래그→회전 4번이면 원래 방향→복제→삭제. 0cm 입력 거부. 모바일 에뮬레이션(360px)에서 탭 선택·드래그 동작.
- [ ] **Step 5: Commit** — `git add src && git commit -m "feat: furniture panel and item toolbar"`

---

### Task 11: 저장·불러오기·PNG 내보내기

**Files:**
- Modify: `src/App.tsx`, `src/components/TopBar.tsx`

**Interfaces:**
- Consumes: `saveProject`, `loadProject`, `PlanCanvasProps.stageRef`

- [ ] **Step 1: 시작 시 불러오기** — `useReducer` 초기화에서 `loadProject()`가 있으면 `{ project, selectedId: null }`.
- [ ] **Step 2: 자동 저장** — `useEffect([state.project])`에서 바로 `saveProject`(디바운스 없음: `moveItem`은 dragEnd에만 발생하므로 저장 횟수가 적고, 탭을 바로 닫아도 유실 없음). 실패면 `status`에 `quota` → "저장 공간이 부족합니다. 더 작은 평면도 이미지를 사용해 주세요." / `unavailable` → "이 브라우저에서는 저장할 수 없습니다.". 저장 버튼은 즉시 저장 후 결과 표시.
- [ ] **Step 3: PNG 내보내기** — 선택 해제 후 다음 프레임에 `stageRef.current.toDataURL({ pixelRatio: Math.max(1, 1 / view) })` → `<a download="baechi-haebom.png">` 클릭. 내보내기 버튼 옆에 "iPhone에서 이미지가 새 탭으로 열리면 길게 눌러 저장하세요." 안내 한 줄.
- [ ] **Step 4: 수동 확인** — 새로고침 후 배치 유지. 드래그 직후 탭 닫고 다시 열어도 유지. 사생활 보호 창에서 앱이 죽지 않음. 내보낸 PNG에 선택 강조선 없음. 360px 화면에서 내보낸 PNG의 가로 크기가 평면도 원본(`widthPx`)과 같음.
- [ ] **Step 5: 테스트·빌드** — `npm test && npm run build` / 통과
- [ ] **Step 6: Commit** — `git commit -am "feat: autosave and png export"`

---

### Task 12: 모바일 레이아웃과 배포

**Files:**
- Modify: `src/App.css`, `vite.config.ts`
- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1: 반응형** — 768px 이상: 좌측 가구 패널 + 중앙 캔버스. 미만: 캔버스 위, 가구 패널은 하단 접이식 시트. 버튼 최소 44×44px.
- [ ] **Step 2: GitHub Pages base** — `vite.config.ts`에 `base: '/<저장소이름>/'` (저장소 이름 확정 후 기입).
- [ ] **Step 3: 배포 워크플로** — push to `main` 시 `npm ci && npm test && npm run build` 후 `dist/`를 Pages에 배포 (actions/upload-pages-artifact, actions/deploy-pages). 워크플로에 `permissions: { contents: read, pages: write, id-token: write }` 명시. 저장소 Settings → Pages → Source를 "GitHub Actions"로 설정(사용자가 직접). Action 버전은 작성 시점 최신 메이저로 확인.
- [ ] **Step 4: 수동 확인** — 실제 휴대폰에서 업로드→보정→배치→저장→PNG 전 과정. 360px 폭에서 가로 스크롤 없음.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "feat: mobile layout and pages deploy"`

---

## Self-Review 결과

- Spec 대응: 업로드(T6·7·8), 축척(T2·9), 프리셋·직접 입력(T3·10), 드래그·90° 회전·삭제·복제(T4·8·10), 저장·PNG(T5·11), 반응형·배포(T12), 리스크 표의 비공식 문구(T8)·축척 오차 안내(T9). Spec "해상도 낮을 때 전용면적 수기 입력" 보조 경로는 MVP에서 제외 — 필요 시 별도 작업.
- 이름 일관성: `computePxPerCm`, `cmToPx`, `pxToCm`, `footprintCm`, `projectReducer`, `saveProject`, `loadProject`, `canvasToFloorplan` 전 Task 동일.
- 캔버스 렌더링은 jsdom에서 테스트 불가 → 수동 확인 목록으로 대체.

## 외부 검토 반영 (2026-12-05, Orca 세션 e9c3ad00)

| 심각도 | Task | 지적 | 반영 |
| --- | --- | --- | --- |
| 중요 | 5·6 | PNG dataURL이 localStorage 한도 초과 위험 | JPEG 0.85 저장 + 흰 배경 |
| 중요 | 11 | `pixelRatio: 2` 고정은 모바일에서 저해상도 | `Math.max(1, 1 / view)` |
| 중요 | 5 | items 요소 형식 미검증 | 요소별 검증 + 테스트 2개 |
| 사소 | 8·9 | measure 모드가 타입에 없음 | `mode`에 `'measure'`, 콜백 `onTwoPoints`로 통합 |
| 사소 | 11 | 디바운스 중 탭 닫으면 유실 | 디바운스 제거, 즉시 저장 |
| 사소 | 8 | 컨테이너 폭 0·리사이즈 | 측정 + ResizeObserver |
| 사소 | 8 | 보정 중 가구 드래그 | `draggable={mode === 'edit'}` |
| 사소 | 3 | `randomUUID`는 보안 컨텍스트 전용 | `newId()` 폴백 |
| 사소 | 8 | `<Image>` 로드 방법 | `new window.Image()` 직접 로드(`use-image` 미도입) |
| 사소 | 12 | Pages 권한 누락 | permissions 블록 + Pages 소스 설정 |
| 사소 | 11 | iOS `download` 제한 | 안내 문구 한 줄 |
| 사소 | 2 | NaN 좌표 미검증 | 테스트 추가 |
