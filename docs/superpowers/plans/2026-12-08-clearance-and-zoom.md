# 배치해봄 3단계: 문 열림/여유 공간 표시 및 캔버스 줌/팬 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 `Item` 모델에 하위 호환되는 가구 앞쪽 여유 공간(`clearanceCm`)과 방문·현관문 열림 반경(`kind: 'door'`, 90° 부채꼴)을 추가하고, `PlanCanvas`에 뷰포트 맞춤 Konva 네이티브 줌/팬(휠·핀치·배경 드래그·플로팅 버튼)과 줌/팬 독립 원본 해상도 PNG 내보내기, 그리고 `LayoutBar` 이름 변경 폼 보완을 구현한다.

**Architecture:** 도메인 모델(`types.ts`, `items.ts`, `presets.ts`)과 `projectStore.ts`/`projectReducer.ts`에 선택 필드(`kind`, `clearanceCm`, `hinge`)와 `flipDoorHinge` 액션을 확장한다. 모든 줌·팬·핀치·좌표 변환·드래그 경계·뷰포트 중심 계산은 순수 모듈(`src/floorplan/camera.ts`)로 분리하고, `PlanCanvas.tsx`가 뷰포트 맞춤 `<Stage>`와 Konva `Wedge`/점선 여유 공간/줌 컨트롤을 렌더링하며, `App.tsx`가 `showClearance` 토글·뷰포트 중앙 스폰·임시 카메라 리셋 PNG 내보내기를 연결한다.

**Tech Stack:** Vite `^8.4.0`, React `^19.3.1`, TypeScript `~7.0.2`, `konva` `^10.13.0`, `react-konva` `^19.3.2` (`Wedge`, `Line`, `Circle`, `Rect`, `Text`, `Group`, `Stage`), Vitest + jsdom (`@testing-library/react` 없음 — `createRoot` + `act`), `oxlint`.

**Spec:** `docs/superpowers/specs/2026-12-08-clearance-and-zoom-design.md`

## Global Constraints

- 기존 프로젝트 제약 유지: 서버·로그인·외부 API 없음(기존 OCR CDN 제외), 앱 이름 `배치해봄`, LH 로고 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음, `base: './'` 유지, PNG 파일명 `baechi-haebom.png` 유지.
- 새 npm 패키지 추가 금지. 저장소 키 `baechi-haebom:project:v1`, `version: 1` 유지.
- 기존 테스트 계약 유지: `FURNITURE_PRESETS` 5종 및 기존 `createItem` 기본 호출의 반환 구조(불필요한 optional 필드 미주입)를 유지해 기존 205개 테스트가 모두 통과해야 한다.
- TypeScript / 린트 제약: `tsconfig.app.json`(`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`)과 `oxlint`(`react/rules-of-hooks`, `react/only-export-components`) 준수. `src/` 아래 `node:*` import 금지, 타입 import는 `import type` 필수, `useEffect` 내 불필요한 `setState` 호출을 피하고 파생 상태 패턴을 사용한다.
- 모든 버튼·스와치·줌 컨트롤·체크박스 터치 영역은 최소 `44×44px`을 확보한다.
- 고정 상수 및 문구:
  - 여유 공간 범위: `MIN_CLEARANCE_CM = 0`, `MAX_CLEARANCE_CM = 200`, 빠른 선택 `CLEARANCE_PRESETS = [0, 50, 60, 70, 90]` (`'없음'`, `'50cm'`, `'60cm'`, `'70cm'`, `'90cm'`)
  - 여유 공간 오류 문구: `'여유 공간은 0~200cm 사이로 입력해 주세요.'`
  - 문 프리셋: `'방문 열림'`(80cm, `left`), `'현관문 열림'`(90cm, `left`), 기본 색 `'gray'`
  - 줌 범위: `MIN_ZOOM = 1`, `MAX_ZOOM = 5`, `ZOOM_BUTTON_FACTOR = 1.25`, `WHEEL_ZOOM_FACTOR = 1.15`, `PAN_DRAG_THRESHOLD_PX = 6`
  - UI 라벨: 체크박스 `'여유 공간'`, 문 섹션 `'문 열림'`, 툴바 `'좌/우 반전'`, 줌 컨트롤 `aria-label="캔버스 확대 축소"` (`'축소'`, `'배율 초기화'`, `'확대'`)
- 매 태스크 완료 후 `npm test`, `npm run lint`, 최종 완료 시 `npm run build`까지 통과해야 한다.

## Review Focus

1. 확대·이동(예: 300% 줌 + 팬) 상태에서 `"PNG 내보내기"`를 실행하면 `stage`의 `position`/`scale`을 임시로 `(0, 0)`과 `baseView`로 전환해 전체 평면도 원본 해상도(100%)를 캡처한 뒤 `finally`에서 원래 줌/팬 상태를 복원하며, 가구·여유 공간·문 라벨 `fontSize`는 `baseView` 기준으로 고정되어 줌 배율에 따라 글자 크기가 변하지 않는다 (Task 4, Task 5).
2. 확대 상태에서 배경을 6px 이상 드래그해 팬하거나 두 손가락 핀치 줌을 마친 직후 발생하는 `pointerclick`은 1회 억제되어, 축척 점 A/B가 오입력되거나 선택된 가구가 의도치 않게 해제되지 않는다 (Task 4).
3. 확대·이동 상태에서 가구와 축척/측정 핸들의 `dragBoundFunc`는 `clampDragPosToFloorplan(pos, camera, baseView, widthPx, heightPx)`로 계산되어 평면도의 어느 영역으로도 막힘 없이 드래그할 수 있다 (Task 2, Task 4).
4. 기존 `v1` 저장 데이터(`kind`/`clearanceCm`/`hinge` 없음)는 그대로 로드되고, `clearanceCm < 0` 또는 `> 200`, 잘못된 `kind`/`hinge`가 들어간 손상 데이터는 `loadProject()`에서 `null`로 거부된다 (Task 1).
5. `LayoutBar`에서 이름 변경 폼이 열린 채 다른 배치안 탭을 클릭하거나 `disabled`(축척/측정 모드)로 전환되면 이름 변경 폼이 즉시 닫히거나 숨겨지고, 확대 상태에서 새 가구/문을 추가하면 현재 화면에 보이는 뷰포트 중심에 배치된다 (Task 3, Task 5).

---

## File Structure

| 파일 | 책임 |
| --- | --- |
| `src/model/types.ts` | `ItemKind`, `DoorHinge` 추가, `Item`에 `kind?`, `clearanceCm?`, `hinge?` 확장 |
| `src/model/items.ts` | `MIN_CLEARANCE_CM`, `MAX_CLEARANCE_CM`, `CLEARANCE_PRESETS`, 판별/해석 헬퍼, `createDoorItem`, `flipDoorHinge`, `updateItem` 확장 |
| `src/model/items.test.ts` | 기존 15개 유지 + 여유 공간·문 생성/반전/수정 테스트 추가 |
| `src/model/presets.ts` | 기존 `FURNITURE_PRESETS` 5종 유지 + `DoorPreset`, `DOOR_PRESETS` 2종 추가 |
| `src/storage/projectStore.ts` | `isItem`에 `kind`/`clearanceCm`/`hinge` 검증 추가 |
| `src/storage/projectStore.test.ts` | 기존 25개 유지 + 여유 공간·문 왕복 저장 및 오염 거부 테스트 추가 |
| `src/state/projectReducer.ts` | `flipDoorHinge` 액션 추가(Undo 히스토리 기록) |
| `src/state/projectReducer.test.ts` | 기존 25개 유지 + `flipDoorHinge` 및 Undo 복구 테스트 추가 |
| `src/floorplan/camera.ts` | `Camera`, `DEFAULT_CAMERA`, `clampPan`, `zoomAtPoint`, `panBy`, `pinchGestureCamera`, `screenToImage`, `clampDragPosToFloorplan`, `viewportCenterInImage`, `isDefaultCamera` |
| `src/floorplan/camera.test.ts` | `camera.ts` 순수 수학 단위 테스트 |
| `src/components/TopBar.tsx` | 선택 props `showClearance?`, `onShowClearanceChange?` 및 `'여유 공간'` 체크박스 |
| `src/components/FurniturePanel.tsx` | 선택 prop `onAddDoor?` 및 `"문 열림"` 프리셋 버튼 2종 |
| `src/components/ItemToolbar.tsx` | 가구 앞쪽 여유 공간 입력+프리셋, 문 `'좌/우 반전'` 버튼 및 문 폭 수정 폼 |
| `src/components/ItemToolbar.test.tsx` | 기존 6개 유지 + 여유 공간·문 편집/반전 DOM 테스트 추가 |
| `src/components/LayoutBar.tsx` | 탭 전환 시 이름 변경 폼 닫기, `disabled` 시 이름 변경 폼 숨김 |
| `src/components/LayoutBar.test.tsx` | 기존 6개 유지 + 탭 전환/`disabled` 이름 변경 폼 닫힘 테스트 추가 |
| `src/components/PlanCanvas.tsx` | 뷰포트 맞춤 `baseView`, Konva 줌/팬(휠·핀치·배경 팬·플로팅 컨트롤), 가구 여유 공간 점선 영역, 방문 90° `Wedge` 렌더, `onViewportCenterChange` |
| `src/components/PlanCanvas.zoom.test.tsx` | 줌 컨트롤(`-`/`100%`/`+`), 휠 줌, 새 평면도 리셋, `onViewportCenterChange` DOM 테스트 |
| `src/App.tsx` | `showClearance`, `viewportCenterRef`, `handleAddDoor`, 뷰포트 중앙 배치, 줌/팬 독립 PNG 내보내기, 컴포넌트 연결 |
| `src/App.css` | 뷰포트 맞춤 레이아웃(`.app`, `.app-canvas`, `.plan-canvas`), `.zoom-controls`, `.furniture-doors`, `.clearance-presets`, 360px 모바일 대응 |
| `src/App.clearanceZoom.test.tsx` | 방문 추가·반전·Undo·저장, 여유 공간 수정·토글, 확대 중 PNG 내보내기 리셋/복원 통합 테스트 |

---

### Task 1: 여유 공간 · 문 열림 도메인 모델 · 프리셋 · 저장소 · 리듀서 확장

**Files:**
- Modify: `src/model/types.ts:1-40`
- Modify: `src/model/items.ts:1-68`
- Modify: `src/model/items.test.ts`
- Modify: `src/model/presets.ts:1-9`
- Modify: `src/storage/projectStore.ts:34-50`
- Modify: `src/storage/projectStore.test.ts`
- Modify: `src/state/projectReducer.ts:1-165`
- Modify: `src/state/projectReducer.test.ts`

**Interfaces:**
- Consumes:
  - `ItemColor`, `Item` from `./types`
  - `resolveItemColor` from `./colors`
- Produces:
  - In `src/model/types.ts`:
    - `export type ItemKind = 'furniture' | 'door'`
    - `export type DoorHinge = 'left' | 'right'`
    - `Item`에 `kind?: ItemKind; clearanceCm?: number; hinge?: DoorHinge` 추가
  - In `src/model/items.ts`:
    - `export const MIN_CLEARANCE_CM = 0`
    - `export const MAX_CLEARANCE_CM = 200`
    - `export const CLEARANCE_PRESETS = [0, 50, 60, 70, 90] as const`
    - `export function isItemKind(value: unknown): value is ItemKind`
    - `export function isDoorHinge(value: unknown): value is DoorHinge`
    - `export function isValidClearance(cm: number): boolean`
    - `export function resolveItemKind(item: Pick<Item, 'kind'>): ItemKind`
    - `export function resolveClearanceCm(item: Pick<Item, 'kind' | 'clearanceCm'>): number`
    - `export function resolveDoorHinge(item: Pick<Item, 'hinge'>): DoorHinge`
    - `export function createDoorItem(spec: { name: string; wCm: number; hinge?: DoorHinge }, at: { xCm: number; yCm: number }): Item`
    - `export function flipDoorHinge(item: Item): Item`
    - `ItemUpdatePatch`에 `clearanceCm?: number; hinge?: DoorHinge` 추가 및 `updateItem` 확장
  - In `src/model/presets.ts`:
    - `export type DoorPreset = { key: string; name: string; wCm: number; hinge: DoorHinge }`
    - `export const DOOR_PRESETS: DoorPreset[]` (2종: `'방문 열림'` 80cm, `'현관문 열림'` 90cm)
  - In `src/state/projectReducer.ts`:
    - `Action`에 `{ type: 'flipDoorHinge'; id: string }` 추가

- [ ] **Step 1: 실패하는 단위 테스트 추가 (`items.test.ts`, `projectStore.test.ts`, `projectReducer.test.ts`)**

- `src/model/items.test.ts`:
  - `DOOR_PRESETS` 2종 모두 유효 크기(`80`, `90`), `FURNITURE_PRESETS`는 기존 5종 유지.
  - `isValidClearance`: `0`, `60`, `200`은 `true`; `-1`, `201`, `NaN`, `Infinity`는 `false`.
  - `createDoorItem`: `kind: 'door'`, `wCm === dCm`, `color: 'gray'`, 기본 `hinge: 'left'`.
  - `flipDoorHinge`: 문은 `'left'` ↔ `'right'` 전환, 일반 가구는 원본 참조(`toBe`) 반환.
  - `updateItem`:
    - 가구에 `clearanceCm: 60` 반영, `clearanceCm: 0`이면 `clearanceCm: undefined` 정규화(이미 없으면 원본 참조 반환), `clearanceCm: 201` 또는 `-1`이면 원본 참조 반환.
    - 문(`kind: 'door'`)에 `wCm: 95, dCm: 60` 패치 시 `wCm: 95, dCm: 95`로 동기화되고 `clearanceCm`은 저장하지 않는다.
- `src/storage/projectStore.test.ts`:
  - `clearanceCm: 60` 가구 및 `kind: 'door', hinge: 'right'` 문이 왕복 저장된다.
  - `clearanceCm: -1`, `clearanceCm: 201`, `kind: 'window'`, `hinge: 'center'`가 포함된 프로젝트는 `loadProject()`에서 `null`을 반환한다.
- `src/state/projectReducer.test.ts`:
  - `flipDoorHinge`: 문 경첩을 좌↔우 전환하고 `past`에 기록하며 `undo`로 원복된다. 일반 가구·없는 id는 `state` 참조 그대로 반환.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/model/items.test.ts src/storage/projectStore.test.ts src/state/projectReducer.test.ts`
Expected: FAIL

- [ ] **Step 3: `types.ts`, `items.ts`, `presets.ts`, `projectStore.ts`, `projectReducer.ts` 구현**

- `updateItem`은 일반 가구에서 `patch.clearanceCm`이 생략되면 기존 `resolveClearanceCm(item)`을 유지하고, `0`으로 주어지면 `undefined`로 정규화해 불필요한 필드가 쌓이지 않게 한다. 최종 값이 기존과 모두 같으면 원본 `item` 참조를 반환한다.
- `createItem` 기본 호출은 기존과 동일하게 `kind`/`clearanceCm`/`hinge`/`color`를 추가하지 않는다.
- `projectReducer`의 `flipDoorHinge`는 `flipDoorHinge(current) === current`면 `state` 그대로 반환하고, 변경 시 `commit(state, withItems(...), state.selectedId)` 호출.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/model/items.test.ts src/storage/projectStore.test.ts src/state/projectReducer.test.ts; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/model/types.ts src/model/items.ts src/model/items.test.ts src/model/presets.ts src/storage/projectStore.ts src/storage/projectStore.test.ts src/state/projectReducer.ts src/state/projectReducer.test.ts
git commit -m "feat(model): add clearance, door-swing items, store validation, and flipDoorHinge"
```

---

### Task 2: 캔버스 카메라(줌 · 팬 · 핀치 · 좌표 변환) 순수 모듈

**Files:**
- Create: `src/floorplan/camera.ts`
- Create: `src/floorplan/camera.test.ts`

**Interfaces:**
- Consumes:
  - `Point` from `../model/types`
- Produces:
  - `export const MIN_ZOOM = 1`
  - `export const MAX_ZOOM = 5`
  - `export const ZOOM_BUTTON_FACTOR = 1.25`
  - `export const WHEEL_ZOOM_FACTOR = 1.15`
  - `export const PAN_DRAG_THRESHOLD_PX = 6`
  - `export type Camera = { zoom: number; x: number; y: number }`
  - `export const DEFAULT_CAMERA: Camera = { zoom: 1, x: 0, y: 0 }`
  - `export function clampPan(pan: Point, zoom: number, stageW: number, stageH: number): Point`
  - `export function zoomAtPoint(camera: Camera, nextZoom: number, focalScreen: Point, stageW: number, stageH: number): Camera`
  - `export function panBy(camera: Camera, dx: number, dy: number, stageW: number, stageH: number): Camera`
  - `export function pinchGestureCamera(startCamera: Camera, p1Start: Point, p2Start: Point, p1Now: Point, p2Now: Point, stageW: number, stageH: number): Camera`
  - `export function screenToImage(screenPt: Point, camera: Camera, baseView: number): Point`
  - `export function clampDragPosToFloorplan(screenPos: Point, camera: Camera, baseView: number, floorplanW: number, floorplanH: number): Point`
  - `export function viewportCenterInImage(camera: Camera, baseView: number, stageW: number, stageH: number, floorplanW: number, floorplanH: number): Point`
  - `export function isDefaultCamera(camera: Camera): boolean`

- [ ] **Step 1: 실패하는 단위 테스트 `src/floorplan/camera.test.ts` 작성**

```ts
import { describe, expect, test } from 'vitest'
import {
  DEFAULT_CAMERA,
  MAX_ZOOM,
  MIN_ZOOM,
  clampDragPosToFloorplan,
  clampPan,
  isDefaultCamera,
  panBy,
  pinchGestureCamera,
  screenToImage,
  viewportCenterInImage,
  zoomAtPoint,
} from './camera'

describe('camera 순수 수학', () => {
  test('clampPan은 zoom<=1에서 원점을 반환하고 확대 시 도면 경계 안으로 자른다', () => {
    expect(clampPan({ x: -50, y: 20 }, 1, 800, 600)).toEqual({ x: 0, y: 0 })
    expect(clampPan({ x: 50, y: -2000 }, 2, 800, 600)).toEqual({ x: 0, y: -600 })
    expect(clampPan({ x: -1200, y: 30 }, 2, 800, 600)).toEqual({ x: -800, y: 0 })
  })

  test('zoomAtPoint는 초점 아래 도면 좌표를 고정하고 MIN~MAX 범위로 제한한다', () => {
    const focal = { x: 200, y: 150 }
    const before = screenToImage(focal, DEFAULT_CAMERA, 0.5)
    const zoomed = zoomAtPoint(DEFAULT_CAMERA, 2, focal, 800, 600)
    const after = screenToImage(focal, zoomed, 0.5)
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.y).toBeCloseTo(before.y, 6)

    expect(zoomAtPoint(DEFAULT_CAMERA, 99, focal, 800, 600).zoom).toBe(MAX_ZOOM)
    expect(zoomAtPoint(zoomed, 0.2, focal, 800, 600)).toEqual({ zoom: MIN_ZOOM, x: 0, y: 0 })
  })

  test('panBy는 zoom=1에서 무변경이고 확대 시 경계 안에서 이동한다', () => {
    expect(panBy(DEFAULT_CAMERA, -40, -40, 800, 600)).toBe(DEFAULT_CAMERA)
    const cam = { zoom: 2, x: -100, y: -100 }
    expect(panBy(cam, -900, 200, 800, 600)).toEqual({ zoom: 2, x: -800, y: 0 })
  })

  test('pinchGestureCamera는 두 손가락 확대·축소·동시 이동을 계산하고 거리 0은 방어한다', () => {
    const cam = pinchGestureCamera(
      DEFAULT_CAMERA,
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 50, y: 100 },
      { x: 250, y: 100 },
      800,
      600,
    )
    expect(cam.zoom).toBeCloseTo(2, 6)
    expect(cam.x).toBeCloseTo(-150, 6)
    expect(cam.y).toBeCloseTo(-100, 6)

    expect(
      pinchGestureCamera(
        DEFAULT_CAMERA,
        { x: 100, y: 100 },
        { x: 100, y: 100 },
        { x: 100, y: 100 },
        { x: 200, y: 100 },
        800,
        600,
      ),
    ).toBe(DEFAULT_CAMERA)
  })

  test('clampDragPosToFloorplan과 viewportCenterInImage는 확대·이동된 카메라를 반영한다', () => {
    const cam = { zoom: 2, x: -400, y: -300 }
    // baseView=0.5, floorplan=1600x1200 -> stage=800x600, effectiveScale=1.0
    expect(clampDragPosToFloorplan({ x: -500, y: 2000 }, cam, 0.5, 1600, 1200)).toEqual({
      x: -400,
      y: 900,
    })
    expect(viewportCenterInImage(DEFAULT_CAMERA, 0.5, 800, 600, 1600, 1200)).toEqual({
      x: 800,
      y: 600,
    })
    expect(viewportCenterInImage(cam, 0.5, 800, 600, 1600, 1200)).toEqual({
      x: 800,
      y: 600,
    })
    expect(viewportCenterInImage({ zoom: 2, x: 0, y: 0 }, 0.5, 800, 600, 1600, 1200)).toEqual({
      x: 400,
      y: 300,
    })
    expect(isDefaultCamera(DEFAULT_CAMERA)).toBe(true)
    expect(isDefaultCamera(cam)).toBe(false)
  })
})
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/floorplan/camera.test.ts`
Expected: FAIL

- [ ] **Step 3: `src/floorplan/camera.ts` 구현**

설계 문서 5.3의 수식 그대로 순수 함수를 구현한다(`viewportCenterInImage`는 `screenToImage({ x: stageW / 2, y: stageH / 2 }, camera, baseView)` 결과를 `[0, floorplanW] × [0, floorplanH]`로 클램프, `baseView <= 0`이면 `{ x: floorplanW / 2, y: floorplanH / 2 }` 반환).

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/floorplan/camera.test.ts; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/floorplan/camera.ts src/floorplan/camera.test.ts
git commit -m "feat(floorplan): add pure canvas camera math for zoom, pan, and pinch"
```

---

### Task 3: UI 컴포넌트 확장 (`TopBar`, `FurniturePanel`, `ItemToolbar`, `LayoutBar` 보완)

**Files:**
- Modify: `src/components/TopBar.tsx`
- Modify: `src/components/FurniturePanel.tsx`
- Modify: `src/components/ItemToolbar.tsx`
- Modify: `src/components/ItemToolbar.test.tsx`
- Modify: `src/components/LayoutBar.tsx`
- Modify: `src/components/LayoutBar.test.tsx`

**Interfaces:**
- Consumes:
  - `CLEARANCE_PRESETS`, `isValidClearance`, `resolveClearanceCm`, `resolveDoorHinge`, `resolveItemKind` from `../model/items`
  - `DOOR_PRESETS` from `../model/presets`
  - `DoorHinge` from `../model/types`
- Produces:
  - `TopBar`: 선택 props `showClearance?: boolean; onShowClearanceChange?: (on: boolean) => void`
  - `FurniturePanel`: 선택 prop `onAddDoor?: (spec: { name: string; wCm: number; hinge: DoorHinge }) => void`
  - `ItemToolbar`: 선택 prop `onFlipHinge?: () => void`, `onUpdate`에 `clearanceCm` 포함
  - `LayoutBar`: 탭 전환·`disabled` 시 이름 변경 폼 자동 닫기/숨김

- [ ] **Step 1: 실패하는 컴포넌트 DOM 테스트 추가 (`ItemToolbar.test.tsx`, `LayoutBar.test.tsx`)**

- `src/components/ItemToolbar.test.tsx`에 추가:
  - 일반 가구 수정 폼에서 `'60cm'` 프리셋 버튼 클릭 후 `'적용'` → `onUpdate`에 `clearanceCm: 60` 포함.
  - 앞쪽 여유 공간에 `'201'` 입력 후 `'적용'` → `role="alert"`에 `'여유 공간은 0~200cm 사이로 입력해 주세요.'` 표시, `onUpdate` 미호출.
  - 상단 행에 `clearanceCm: 60`이 있는 가구는 `'여유 +60cm'` 텍스트 표시.
  - 문(`kind: 'door', wCm: 80, dCm: 80, hinge: 'left'`)은 상단 행에 `'문 폭 80cm (좌경첩)'`과 `'좌/우 반전'` 버튼 표시(클릭 시 `onFlipHinge` 호출), 수정 폼에는 `'문 폭cm'` 입력만 있고 `'앞쪽 여유cm'`는 없으며, 문 폭 `'90'` 적용 시 `onUpdate`에 `wCm: 90, dCm: 90` 전달.
- `src/components/LayoutBar.test.tsx`에 추가:
  - `'이름 변경'`을 열어 둔 채 다른 배치안 탭 클릭 시 `onSelect` 호출과 함께 이름 변경 입력 폼이 닫힌다.
  - `'이름 변경'`을 열어 둔 상태에서 `disabled={true}`로 리렌더하면 이름 변경 폼이 화면에 보이지 않는다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/components/ItemToolbar.test.tsx src/components/LayoutBar.test.tsx`
Expected: FAIL

- [ ] **Step 3: `TopBar.tsx`, `FurniturePanel.tsx`, `ItemToolbar.tsx`, `LayoutBar.tsx` 구현**

- `TopBar.tsx`: `onShowClearanceChange !== undefined`일 때 `'눈금 자석'` 체크박스 옆에 `<label className="top-bar-magnet"><input type="checkbox" checked={showClearance} onChange={...} /><span>여유 공간</span></label>` 렌더.
- `FurniturePanel.tsx`: `onAddDoor !== undefined`일 때 기존 `.furniture-presets` 아래(직접 입력 폼 위)에 `<div className="furniture-doors"><h3 className="furniture-form-title">문 열림</h3>...</div>`로 `DOOR_PRESETS` 버튼(`${preset.name} ${preset.wCm}cm`)을 렌더하고 클릭 시 `onAddDoor(...)` 호출 후 모바일 시트 접기(`setOpen(false)`).
- `ItemToolbar.tsx`:
  - `isDoor = resolveItemKind(item) === 'door'`, `hinge = resolveDoorHinge(item)`, `clearance = resolveClearanceCm(item)`.
  - 상단 행: `isDoor`면 `문 폭 ${item.wCm}cm (${hinge === 'left' ? '좌경첩' : '우경첩'})` 및 `onFlipHinge` 버튼 `'좌/우 반전'` 표시; 일반 가구면 기존 `점유 ${w}×${d}cm` + `clearance > 0 ? ` · 여유 +${clearance}cm` : ''`.
  - 수정 폼:
    - `isDoor`: `aria-label="가구 이름"`, `aria-label="문 폭cm"`, 색상 6종, `onUpdate({ name, wCm, dCm: wCm, color: draftColor })`.
    - 일반 가구: `aria-label="가구 이름"`, `aria-label="가구 가로cm"`, `aria-label="가구 세로cm"`, `aria-label="앞쪽 여유cm"` + 빠른 선택 버튼(`CLEARANCE_PRESETS`: `0`은 `'없음'`, 나머지는 `` `${cm}cm` ``, `aria-pressed={Number(clearanceDraft || 0) === cm}`), 색상 6종. `clearanceDraft.trim() === ''`이면 `0`, 유한수 아니거나 `!isValidClearance(c)`이면 `'여유 공간은 0~200cm 사이로 입력해 주세요.'` 표시.
- `LayoutBar.tsx`:
  - 탭 클릭: `onClick={() => { closeRename(); onSelect(layout.id) }}`.
  - 이름 변경 폼 조건: `{renaming && !disabled && (...)}`.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/components/ItemToolbar.test.tsx src/components/LayoutBar.test.tsx src/components/PwaBanner.test.tsx; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/components/TopBar.tsx src/components/FurniturePanel.tsx src/components/ItemToolbar.tsx src/components/ItemToolbar.test.tsx src/components/LayoutBar.tsx src/components/LayoutBar.test.tsx
git commit -m "feat(ui): add clearance/door controls and close LayoutBar rename on switch/disable"
```

---

### Task 4: `PlanCanvas.tsx` 뷰포트 맞춤 · Konva 줌/팬 · 여유 공간 및 부채꼴 문 렌더링

**Files:**
- Modify: `src/components/PlanCanvas.tsx:1-380`
- Create: `src/components/PlanCanvas.zoom.test.tsx`

**Interfaces:**
- Consumes:
  - `Wedge` from `react-konva`
  - `resolveClearanceCm`, `resolveDoorHinge`, `resolveItemKind` from `../model/items`
  - `Camera`, `DEFAULT_CAMERA`, `MAX_ZOOM`, `MIN_ZOOM`, `PAN_DRAG_THRESHOLD_PX`, `WHEEL_ZOOM_FACTOR`, `ZOOM_BUTTON_FACTOR`, `clampDragPosToFloorplan`, `clampPan`, `isDefaultCamera`, `panBy`, `pinchGestureCamera`, `screenToImage`, `viewportCenterInImage`, `zoomAtPoint` from `../floorplan/camera`
- Produces:
  - `PlanCanvasProps` 확장: `showClearance?: boolean`, `onViewportCenterChange?: (centerPx: Point) => void`
  - 뷰포트 맞춤 `<Stage>` + 휠·핀치·배경 드래그 팬 + 우하단 `.zoom-controls` + 가구 여유 공간 + 방문 90° `Wedge`

- [ ] **Step 1: 실패하는 캔버스 줌 테스트 `src/components/PlanCanvas.zoom.test.tsx` 작성**

`vi.mock('react-konva', ...)`로 `Stage`의 `x`, `y`, `scaleX`, `scaleY`, `width`, `height`, `onWheel`과 `Wedge`/`Rect`/`Line` props를 관찰하고 `createRoot` + `act`로 다음을 검증한다:
1. 컨테이너 `clientWidth = 800, clientHeight = 600`, 평면도 `1600 × 1200`일 때 `baseView = 0.5`, `Stage` 크기 `800 × 600`, 초기 배율 표시 `'100%'`, `'축소'`·`'배율 초기화'` 버튼 비활성, `'확대'` 버튼 활성.
2. `'확대'` 버튼 클릭 시 `'125%'`로 증가하고 `Stage.scaleX`가 `0.5 * 1.25`가 되며 `'축소'`·`'배율 초기화'`가 활성화된다. `'확대'`를 반복해 `500%`에 도달하면 `'확대'` 버튼이 비활성화된다. `'배율 초기화'` 클릭 시 `'100%'`(`x=0, y=0`)로 복귀.
3. `Stage.onWheel`(`deltaY: -100`, 포인터 `(200, 150)`) 호출 시 `preventDefault`가 호출되고 배율이 증가하며 `onViewportCenterChange`가 갱신된 중심 좌표를 보고한다.
4. 새 평면도(`imageDataUrl` 변경)가 들어오면 배율이 `'100%'`로 자동 리셋된다.
5. `showClearance={true}`일 때 여유 공간이 있는 가구는 점선 `Rect`와 `+60cm` `Text`를 렌더하고, `showClearance={false}`일 때는 숨긴다. `kind: 'door'` 문은 `showClearance={false}`여도 `Wedge`가 계속 렌더된다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/components/PlanCanvas.zoom.test.tsx`
Expected: FAIL

- [ ] **Step 3: `src/components/PlanCanvas.tsx` 구현**

- 컨테이너 크기 측정: `ResizeObserver`로 `{ w: element.clientWidth, h: element.clientHeight }`를 `containerSize` 상태로 측정.
- `baseView`: `availW > 0 && floorplan !== null && floorplan.widthPx > 0`일 때 `availH > 0 ? Math.min(availW / floorplan.widthPx, availH / floorplan.heightPx) : availW / floorplan.widthPx`.
- `stageW = floorplan.widthPx * baseView`, `stageH = floorplan.heightPx * baseView`.
- 카메라 상태(파생 패턴으로 `useEffect` `setState` 없이 새 도면 자동 리셋 + 리사이즈 보정):
  - `const [cameraState, setCameraState] = useState<{ dataUrl: string | null; camera: Camera }>({ dataUrl: imageDataUrl, camera: DEFAULT_CAMERA })`
  - `const rawCamera = cameraState.dataUrl === imageDataUrl ? cameraState.camera : DEFAULT_CAMERA`
  - `const camera = stageW > 0 && stageH > 0 ? { zoom: rawCamera.zoom, ...clampPan({ x: rawCamera.x, y: rawCamera.y }, rawCamera.zoom, stageW, stageH) } : DEFAULT_CAMERA`
  - `effectiveScale = baseView * camera.zoom`.
- `onViewChange`: `baseView`만 보고(PNG 내보내기용).
- `onViewportCenterChange`: `useEffect`에서 `stageW > 0 && stageH > 0 && baseView > 0`일 때 `viewportCenterInImage(camera, baseView, stageW, stageH, floorplan.widthPx, floorplan.heightPx)`를 보고.
- **크기 계산 분리:**
  - 핸들(`HANDLE_RADIUS`, `HANDLE_STROKE_WIDTH`, `HANDLE_HIT_STROKE`, `HANDLE_LABEL_FONT_SIZE`), `SEGMENT_LINE_WIDTH`, `MAGNET_RADIUS_SCREEN_PX` → `/ effectiveScale`.
  - 가구·여유 공간·문 라벨 `fontSize` → `baseView` 기준(`Math.max(8, Math.min(16 / baseView, Math.min(wPx, dPx) / 3))`).
- **드래그 경계 & 포인터 변환:**
  - `handleStageClick`: `suppressClickRef.current`가 true이면 false로 끄고 return. 그 외 `screenToImage(pointer, camera, baseView)` 사용.
  - 가구 및 핸들 `dragBoundFunc`: `clampDragPosToFloorplan(pos, camera, baseView, floorplan.widthPx, floorplan.heightPx)`.
- **휠 · 핀치 · 배경 팬:**
  - `handleWheel`: `event.evt.preventDefault()`, `deltaY === 0` 무시, `nextZoom = deltaY < 0 ? camera.zoom * WHEEL_ZOOM_FACTOR : camera.zoom / WHEEL_ZOOM_FACTOR`, `focal = stage?.getPointerPosition() ?? { x: stageW / 2, y: stageH / 2 }`, `zoomAtPoint` 적용.
  - `handleTouchStart` / `handleTouchMove` / `handleTouchEnd`: `touches.length === 2`일 때 `event.evt.preventDefault()`, Stage 컨테이너 rect 기준 상대 좌표로 `pinchGestureCamera` 적용, 핀치 발생 시 `suppressClickRef.current = true` 및 배경 팬 중단.
  - `handleStagePointerDown` / `Move` / `Up`: `camera.zoom > 1`이고 `pinchRef.current === null`이며 `event.target === stage || event.target.name() === 'floorplan'`일 때 팬 후보 시작, `Math.hypot(dx, dy) >= PAN_DRAG_THRESHOLD_PX` 시 `panBy` 적용 및 `didPanRef.current = true`; `pointerup` 시 `didPanRef.current`가 true였으면 `suppressClickRef.current = true`. 캔버스 바깥에서 포인터를 놓아 팬 상태가 고착되지 않도록 `window`의 `pointerup`/`pointercancel`에서도 `panRef.current`를 해제한다.
- **렌더링:**
  - 가구(`resolveItemKind(item) === 'furniture'`): 기존 `<Rect>` + `<Text>` + `showClearance && clearanceCm > 0`일 때 정면 `<Line>` + 점선 여유 `<Rect listening={false}>` + `+${clearanceCm}cm` `<Text listening={false}>`.
  - 문(`resolveItemKind(item) === 'door'`): 설계 5.4의 `hinge === 'left' | 'right'` 기하대로 `<Wedge>`(히트 영역) + 열린 문짝 `<Line>` + 기준벽 `<Line>` + 경첩 `<Circle>` + `${item.name}\n${item.wCm}cm` `<Text listening={false}>`.
- **플로팅 줌 컨트롤 (`.zoom-controls`):**
  - `floorplan !== null && baseView > 0`일 때 `.plan-canvas` 안에 렌더: `'-'`(`aria-label="축소"`), `${Math.round(camera.zoom * 100)}%`(`aria-label="배율 초기화"`), `'+'`(`aria-label="확대"`).

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/components/PlanCanvas.zoom.test.tsx; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/components/PlanCanvas.tsx src/components/PlanCanvas.zoom.test.tsx
git commit -m "feat(canvas): add viewport-fit zoom/pan, clearance zones, and door-swing arcs"
```

---

### Task 5: `App.tsx` 통합 · `App.css` 뷰포트 레이아웃 & 스타일 · 통합 테스트 및 최종 검증

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.css`
- Create: `src/App.clearanceZoom.test.tsx`

**Interfaces:**
- Consumes:
  - `createDoorItem`, `resolveClearanceCm`, `resolveDoorHinge` from `./model/items`
  - `DoorHinge`, `Point` from `./model/types`
  - `PlanCanvas` (`showClearance`, `onViewportCenterChange`), `TopBar` (`showClearance`, `onShowClearanceChange`), `FurniturePanel` (`onAddDoor`), `ItemToolbar` (`onFlipHinge`)
- Produces:
  - 전체 3단계 기능 통합(여유 공간 토글·방문 열림 추가/반전·뷰포트 중앙 스폰·줌/팬 독립 PNG 내보내기·뷰포트 맞춤 360px 반응형 CSS)

- [ ] **Step 1: 실패하는 통합 테스트 `src/App.clearanceZoom.test.tsx` 작성**

`createRoot` + `act` 패턴(`localStorage`에 축척 맞춘 평면도 시드)으로 아래 3개 시나리오를 검증한다:
1. **방문 열림 추가 → `'좌/우 반전'` → `Ctrl+Z` 복구 → 리마운트 영속성:**
   - `'방문 열림 80cm'` 클릭 → 툴바에 `'문 폭 80cm (좌경첩)'` 표시 → `'좌/우 반전'` 클릭 → `'문 폭 80cm (우경첩)'` 및 `localStorage`에 `kind: 'door', hinge: 'right'` 저장 → `Ctrl+Z` 시 `'좌경첩'` 복구.
2. **가구 여유 공간 수정(`+60cm`) 및 `'여유 공간'` 체크박스 토글:**
   - `'양문형 냉장고 90×90cm'` 추가 → `'수정'` → `'60cm'` 클릭 → `'적용'` → 툴바에 `'여유 +60cm'` 표시 및 `localStorage`에 `clearanceCm: 60` 저장.
   - 상단 `'여유 공간'` 체크박스 초기 `checked === true`, 토글 시 `false` ↔ `true` 전환.
3. **확대·이동 상태에서의 PNG 내보내기:**
   - `PlanCanvas`를 모킹해 `stageRef.current`에 가짜 Konva `Stage`(`position`, `scaleX`, `scaleY`, `scale`, `batchDraw`, `toDataURL`)를 연결하고, `position = { x: -300, y: -200 }`, `scale = 1.5`(3배 줌), `baseView = 0.5`인 상태에서 `'PNG 내보내기'` 클릭.
   - `toDataURL` 호출 시점의 `stage`가 `position = { x: 0, y: 0 }`, `scale = { x: 0.5, y: 0.5 }`, `pixelRatio = 2`로 캡처되고, 호출 직후 원래 `position = { x: -300, y: -200 }`, `scale = { x: 1.5, y: 1.5 }`로 복원되었는지 검증한다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/App.clearanceZoom.test.tsx`
Expected: FAIL

- [ ] **Step 3: `src/App.tsx` 통합 구현**

- `const [showClearance, setShowClearance] = useState(true)`
- `const viewportCenterRef = useRef<Point | null>(null)`
- `handleViewportCenterChange = useCallback((centerPx: Point) => { viewportCenterRef.current = centerPx }, [])`
- `handleApplyPrepared`: 새 평면도 적용 시 `viewportCenterRef.current = null` 초기화.
- `spawnPointCm()` 헬퍼: `viewportCenterRef.current ?? { x: floorplan.widthPx / 2, y: floorplan.heightPx / 2 }`를 `pxToCm`로 변환.
- `handleAddItem`: `spawnPointCm()` 사용.
- `handleAddDoor`: `dispatch({ type: 'addItem', item: createDoorItem(spec, spawnPointCm()) })`.
- `handleExport`: 설계 문서 5.5대로 `stage.position` / `stage.scale`을 보관한 뒤 `try`에서 `{ x: 0, y: 0 }`, `{ x: baseView, y: baseView }`, `batchDraw()`, `toDataURL({ pixelRatio })` 실행하고 `finally`에서 원래 `position`/`scale`/`batchDraw()` 복원.
- `TopBar`: `showClearance`, `onShowClearanceChange={setShowClearance}` 전달.
- `FurniturePanel`: `onAddDoor={handleAddDoor}` 전달.
- `PlanCanvas`: `showClearance`, `onViewportCenterChange={handleViewportCenterChange}` 전달.
- `ItemToolbar`:
  - `key={`${selectedItem.id}:${selectedItem.name}:${selectedItem.wCm}:${selectedItem.dCm}:${selectedItem.color ?? 'purple'}:${resolveClearanceCm(selectedItem)}:${resolveDoorHinge(selectedItem)}`}`
  - `onFlipHinge={() => dispatch({ type: 'flipDoorHinge', id: selectedItem.id })}` 전달.

- [ ] **Step 4: `src/App.css` 뷰포트 맞춤 레이아웃 및 3단계 스타일 추가**

- 뷰포트 맞춤 레이아웃:
  - `#root` / `.app`: `height: 100svh; min-height: 100svh; overflow: hidden;` (단 `@media (max-height: 520px)`에서는 `height: auto; overflow: visible;`로 극단적으로 낮은 가로 화면에서 안전 폴백).
  - `.app-body`: `flex: 1 1 auto; min-height: 0; overflow: hidden;`.
  - `.app-canvas`: `display: flex; flex-direction: column; padding: 0; overflow: hidden;`.
  - `.plan-canvas`: `display: flex; flex: 1 1 auto; align-items: center; justify-content: center; width: 100%; height: 100%; min-height: 240px;`.
  - 모바일(`@media (max-width: 767px)`): `.app { height: 100svh; padding-bottom: calc(52px + env(safe-area-inset-bottom)); }`, `.app-footer { flex: 0 0 auto; }`로 `.zoom-controls`가 하단 52px 시트와 고지 문구 위에 깔끔히 떠 있도록 배치.
- `.zoom-controls`: `position: absolute; right: 12px; bottom: 12px; z-index: 3; display: inline-flex; align-items: center; gap: 4px; padding: 4px; border: 1px solid var(--border); border-radius: 10px; background: rgba(255, 255, 255, 0.96); box-shadow: 0 4px 12px rgba(31, 36, 48, 0.12);`, 내부 버튼 최소 `44×44px`, `:disabled` 스타일.
- `.furniture-doors`: `margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border);` + 기존 `.furniture-presets` 재사용.
- `.clearance-presets`: `display: flex; flex-wrap: wrap; gap: 6px;`, 각 버튼 최소 `44×44px`, `[aria-pressed='true']` 강조(`border-color: var(--accent); background: var(--accent-bg); color: var(--accent);`).

- [ ] **Step 5: 전체 테스트 · 린트 · 빌드 검증**

Run: `npm test; npm run lint; npm run build`
Expected:
- 기존 205개 + 3단계 신규 테스트 전체 통과
- `oxlint` 0 warnings, 0 errors
- `tsc -b && vite build` 성공(`pdfToImage` 동적 청크 및 PWA 프리캐시 정상 유지)

- [ ] **Step 6: 커밋**

```sh
git add src/App.tsx src/App.css src/App.clearanceZoom.test.tsx
git commit -m "feat(app): integrate clearance toggle, door placement, viewport spawn, and zoom-safe export"
```
