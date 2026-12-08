# 배치해봄 2단계: 편집 완성도 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 `version: 1` `localStorage` 데이터와 100% 호환을 유지하면서 실행 취소/다시 실행(Undo/Redo), 배치된 가구 이름·치수·색상(6종) 인라인 수정, 같은 평면도 위 다중 배치안(A/B 전환, 최대 5개)을 구현한다.

**Architecture:** `ItemColor` 팔레트(`src/model/colors.ts`), 가구 수정(`updateItem`), 배치안 순수 헬퍼(`src/model/layouts.ts`)를 도메인 모델에 추가하고, `projectStore.ts`는 선택 필드(`color`, `layouts`, `activeLayoutId`)를 검증·동기화한다. `projectReducer.ts`가 메모리 전용 `past`/`future`(최대 50단계)와 배치안·가구 동기화를 단일 책임으로 소유하며, `TopBar`·`LayoutBar`·`ItemToolbar`·`PlanCanvas`·`App.tsx`로 UI와 단축키를 연결한다.

**Tech Stack:** Vite `^8.4.0`, React `^19.3.1`, TypeScript `~7.0.2`, `react-konva` `^19.3.2`, Vitest + jsdom (`@testing-library/react` 없음 — `react-dom/client`의 `createRoot` + `react`의 `act` 사용), `oxlint`.

**Spec:** `docs/superpowers/specs/2026-12-08-editing-completeness-design.md`

## Global Constraints

- 기존 프로젝트 제약 유지: 서버·로그인·외부 API 없음(기존 OCR CDN 제외), 앱 이름 `배치해봄`, LH 로고 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음, `base: './'` 유지, PNG 내보내기 파일명 `baechi-haebom.png` 유지.
- 새 npm 패키지 추가 금지. 저장소 키 `baechi-haebom:project:v1`과 `version: 1` 유지.
- `layouts`, `activeLayoutId`, `Item.color`는 모두 선택 필드로 확장해 기존 `projectStore.test.ts`, `projectReducer.test.ts`, `App.pwa.test.tsx`, `App.prep.test.tsx`와 구버전 저장본이 그대로 통과해야 한다.
- TypeScript / 린트 제약: `tsconfig.app.json`(`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`)과 `oxlint`(`react/rules-of-hooks`, `react/only-export-components`) 준수. `src/` 아래 `node:*` import 금지, 타입 import는 `import type` 필수.
- 모든 버튼·탭·색상 스와치 터치 영역은 최소 `44×44px`을 확보한다.
- 고정 상수 및 문구:
  - 색상 6종: `purple`('보라'), `blue`('파랑'), `green`('초록'), `orange`('주황'), `pink`('분홍'), `gray`('회색') — 기본값 `'purple'`
  - 배치안 제약: `DEFAULT_LAYOUT_ID = 'layout-1'`, `DEFAULT_LAYOUT_NAME = '배치안 1'`, `MAX_LAYOUTS = 5`, `MAX_LAYOUT_NAME_LENGTH = 24`
  - 히스토리 상한: `MAX_HISTORY = 50` (메모리 전용, `localStorage` 저장 안 함)
  - 버튼 문구: `'실행 취소'`, `'다시 실행'`, `'+ 추가'`, `'복제'`, `'이름 변경'`, `'삭제'`, `'수정'`, `'적용'`, `'저장'`, `'취소'`
  - 가구 치수 오류 문구: `'1~1000cm 사이로 입력해 주세요.'`
- 매 태스크 완료 후 `npm test`, `npm run lint`, 최종 완료 시 `npm run build`까지 통과해야 한다.

## Review Focus

1. 기존 `v1` 저장 데이터(`layouts`·`color` 없음)는 `loadProject()`에서 변형 없이 기존 테스트와 동일하게 로드되고, `layouts`가 포함된 데이터는 빈 배열·6개 초과·중복 id·`activeLayoutId` 불일치·잘못된 `Item.color` 시 `null`로 거부된다 (Task 2).
2. `moveItem`이 같은 좌표로 끝나거나 `updateItem`/`renameLayout`이 기존과 같은 값일 때는 `state` 참조를 그대로 반환해 빈 Undo 스냅샷을 쌓지 않으며, `setFloorplan`·`load` 시 `past`/`future`를 비워 이전 base64 평면도 참조 누수를 막는다 (Task 3).
3. `undo`/`redo` 실행 후 `selectedId`가 복원된 활성 배치안의 `items`에 없으면 `null`로 보정하고, `deleteLayout`으로 배치안을 지웠을 때도 `undo` 한 번으로 해당 배치안과 가구들이 복구된다 (Task 3).
4. `ItemToolbar` 수정 폼은 `noValidate`를 사용해 커스텀 치수 오류(`'1~1000cm 사이로 입력해 주세요.'`)를 표시하고, `App.tsx`에서 선택 가구의 속성 기반 `key`를 부여해 Undo/Redo·다른 가구 선택 시 오래된 초안 값이 남지 않으며, 삭제 버튼 빨간 스타일은 `button:last-child`가 아닌 명시적 클래스(`.item-toolbar-delete`)로 적용한다 (Task 4, Task 5).
5. `prepSource !== null`(준비 모달 열림), `mode !== 'edit'`(축척/측정 모드), `isEditableEventTarget(event.target)`(입력창 포커스) 중에는 `Ctrl+Z`/`Ctrl+Shift+Z`/`Ctrl+Y`/`⌘Z`/`⌘⇧Z` 단축키를 가로채지 않고, `LayoutBar`는 `.app-canvas` 바깥에 배치해 절대 위치 `ItemToolbar`와 겹치지 않는다 (Task 5).

---

## File Structure

| 파일 | 책임 |
| --- | --- |
| `src/model/types.ts` | `ItemColor`, `LayoutVariant` 추가, `Item.color?`, `Project.layouts?`, `Project.activeLayoutId?` 확장 |
| `src/model/colors.ts` | 6종 `ITEM_COLORS` 팔레트, `DEFAULT_ITEM_COLOR`, `isItemColor`, `resolveItemColor`, `getItemColorStyle` |
| `src/model/colors.test.ts` | 색상 팔레트·유효성·기본값 폴백 단위 테스트 |
| `src/model/items.ts` | `updateItem` 순수 함수 추가 |
| `src/model/items.test.ts` | 기존 테스트 유지 + `updateItem` 단위 테스트 추가 |
| `src/model/layouts.ts` | `DEFAULT_LAYOUT_ID`, `DEFAULT_LAYOUT_NAME`, `MAX_LAYOUTS`, `MAX_LAYOUT_NAME_LENGTH`, `getProjectLayouts`, `nextLayoutName`, `duplicateLayoutName`, `cloneItemsWithNewIds`, `sanitizeLayoutName` |
| `src/model/layouts.test.ts` | 배치안 순수 헬퍼 단위 테스트 |
| `src/storage/projectStore.ts` | `Item.color`, `Project.layouts`/`activeLayoutId` 유효성 검증 및 `normalizeProject`의 활성 `items` 동기화 |
| `src/storage/projectStore.test.ts` | 기존 16개 테스트 유지 + 색상·다중 배치안 왕복 저장/오염 거부/동기화 테스트 추가 |
| `src/state/projectReducer.ts` | `past`/`future` 히스토리(`MAX_HISTORY = 50`), `updateItem`, 배치안 CRUD(`addLayout`/`duplicateLayout`/`switchLayout`/`renameLayout`/`deleteLayout`), `undo`/`redo` |
| `src/state/projectReducer.test.ts` | 기존 10개 테스트 유지 + 가구 수정·배치안 CRUD·Undo/Redo 정책 단위 테스트 추가 |
| `src/components/ItemToolbar.tsx` | `"수정"` 토글 + 인라인 편집 폼(이름·가로·세로·6종 색상 스와치·오류 표시), `.item-toolbar-delete` 클래스 분리 |
| `src/components/ItemToolbar.test.tsx` | 수정 폼 토글·적용·취소·치수 오류 검증 DOM 테스트 |
| `src/components/LayoutBar.tsx` | 배치안 탭(`role="tablist"`/`role="tab"`), `+ 추가`, `복제`, `이름 변경` 인라인 폼, `삭제` UI |
| `src/components/LayoutBar.test.tsx` | 탭 전환·최대 5개/최소 1개 가드·인라인 이름 변경/`Esc` 취소 DOM 테스트 |
| `src/components/TopBar.tsx` | 선택 props `canUndo`, `canRedo`, `onUndo`, `onRedo` 및 `'실행 취소'`/`'다시 실행'` 버튼 추가 |
| `src/components/PlanCanvas.tsx` | `getItemColorStyle(item.color)` 기반 가구 fill/stroke 렌더링 |
| `src/App.tsx` | `past`/`future` 초기 상태 보정, `LayoutBar`·`TopBar` Undo/Redo·`ItemToolbar` `onUpdate` 연결, Undo/Redo 키보드 단축키 및 가드 |
| `src/App.css` | `.layout-bar*`, `.item-toolbar-delete`, `.item-toolbar-edit*`, `.color-swatch*`, `.top-bar button:disabled` 스타일(360px 무가로스크롤, 44px 터치) |
| `src/App.editing.test.tsx` | `App` 통합 테스트(가구 수정→Undo/Redo 단축키·버튼, 배치안 전환·복제·영속성, 모달/축척모드/입력포커스 중 `Ctrl+Z` 차단) |

---

### Task 1: 가구 색상 팔레트 · 가구 수정 · 다중 배치안 순수 도메인 모델

**Files:**
- Modify: `src/model/types.ts:1-29`
- Create: `src/model/colors.ts`
- Test: `src/model/colors.test.ts`
- Modify: `src/model/items.ts:1-48`
- Modify: `src/model/items.test.ts`
- Create: `src/model/layouts.ts`
- Test: `src/model/layouts.test.ts`

**Interfaces:**
- Consumes:
  - `newId`, `isValidSize` from `./items`
- Produces:
  - In `src/model/types.ts`:
    - `export type ItemColor = 'purple' | 'blue' | 'green' | 'orange' | 'pink' | 'gray'`
    - `export type LayoutVariant = { id: string; name: string; items: Item[] }`
    - `Item`에 `color?: ItemColor` 추가, `Project`에 `layouts?: LayoutVariant[]; activeLayoutId?: string` 추가
  - In `src/model/colors.ts`:
    - `export type ItemColorStyle = { id: ItemColor; label: string; fill: string; selectedFill: string; stroke: string; selectedStroke: string; swatch: string }`
    - `export const DEFAULT_ITEM_COLOR: ItemColor = 'purple'`
    - `export const ITEM_COLORS: readonly ItemColorStyle[]` (6종: `purple`, `blue`, `green`, `orange`, `pink`, `gray`)
    - `export function isItemColor(value: unknown): value is ItemColor`
    - `export function resolveItemColor(color?: ItemColor): ItemColor`
    - `export function getItemColorStyle(color?: ItemColor): ItemColorStyle`
  - In `src/model/items.ts`:
    - `export type ItemUpdatePatch = { name: string; wCm: number; dCm: number; color: ItemColor }`
    - `export function updateItem(item: Item, patch: ItemUpdatePatch): Item`
  - In `src/model/layouts.ts`:
    - `export const DEFAULT_LAYOUT_ID = 'layout-1'`
    - `export const DEFAULT_LAYOUT_NAME = '배치안 1'`
    - `export const MAX_LAYOUTS = 5`
    - `export const MAX_LAYOUT_NAME_LENGTH = 24`
    - `export function getProjectLayouts(project: Project): { layouts: LayoutVariant[]; activeLayoutId: string }`
    - `export function nextLayoutName(layouts: readonly LayoutVariant[]): string`
    - `export function duplicateLayoutName(sourceName: string, layouts: readonly LayoutVariant[]): string`
    - `export function cloneItemsWithNewIds(items: readonly Item[]): Item[]`
    - `export function sanitizeLayoutName(raw: string): string | null`

- [ ] **Step 1: 실패하는 단위 테스트 작성 (`colors.test.ts`, `layouts.test.ts`, `items.test.ts` 추가)**

- `src/model/colors.test.ts`:
  - `ITEM_COLORS`는 6종(`purple`, `blue`, `green`, `orange`, `pink`, `gray`)이며 `purple`은 기존 캔버스 값(`rgba(124, 58, 237, 0.16)`, `rgba(124, 58, 237, 0.34)`, `#7c3aed`, `#4c1d95`)과 일치한다.
  - `isItemColor('blue') === true`, `isItemColor('red') === false`, `isItemColor(123) === false`.
  - `resolveItemColor(undefined) === 'purple'`, `getItemColorStyle(undefined).id === 'purple'`, `getItemColorStyle('orange').label === '주황'`.
- `src/model/items.test.ts`에 `updateItem` 테스트 추가:
  - 이름(앞뒤 공백 trim)·가로·세로·색상 수정이 반영된다.
  - 빈 공백 이름은 `'가구'`로 대체된다.
  - 범위 밖 크기(`wCm: 0`, `dCm: 1001`, `NaN`)는 원본 참조를 그대로 반환한다.
  - 모든 최종 값이 기존과 동일(`color: 'purple'`이고 기존 `item.color === undefined` 포함)하면 원본 참조(`toBe`)를 그대로 반환한다.
- `src/model/layouts.test.ts`:
  - `getProjectLayouts`: `layouts`가 없는 `v1` 프로젝트는 `[{ id: 'layout-1', name: '배치안 1', items }]`와 `'layout-1'` 반환; `activeLayoutId`가 누락/불일치하면 첫 배치안 id로 보정.
  - `nextLayoutName`: `['배치안 1', '배치안 3']`이면 `'배치안 2'` 반환.
  - `duplicateLayoutName`: `'배치안 1'` → `'배치안 1 복사'`, 이미 있으면 `'배치안 1 복사 2'`, 긴 이름(24자)도 `MAX_LAYOUT_NAME_LENGTH`(24) 이내로 자른다.
  - `cloneItemsWithNewIds`: 모든 가구의 치수·좌표·회전·색상은 유지하되 `id`가 원본과 모두 다르다.
  - `sanitizeLayoutName`: 공백만 있으면 `null`, 앞뒤 공백 제거 및 24자 절단.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/model/colors.test.ts src/model/items.test.ts src/model/layouts.test.ts`
Expected: FAIL (`colors`, `layouts`, `updateItem` 미정의)

- [ ] **Step 3: `types.ts`, `colors.ts`, `items.ts`, `layouts.ts` 구현**

설계 문서 5.1~5.2의 정확한 팔레트 값과 시그니처대로 구현한다. `updateItem`은 `resolveItemColor(item.color) === patch.color`이고 `name`/`wCm`/`dCm`이 동일하면 `item` 원본 참조를 반환한다. `duplicateLayoutName`은 접미사(`' 복사'` 또는 `` ` 복사 ${n}` ``)를 붙였을 때 24자를 넘지 않도록 `sourceName` 앞부분을 자른다.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/model/colors.test.ts src/model/items.test.ts src/model/layouts.test.ts; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/model/types.ts src/model/colors.ts src/model/colors.test.ts src/model/items.ts src/model/items.test.ts src/model/layouts.ts src/model/layouts.test.ts
git commit -m "feat(model): add item colors, updateItem, and multi-layout helpers"
```

---

### Task 2: `projectStore` 하위 호환 검증 및 활성 배치안 동기화

**Files:**
- Modify: `src/storage/projectStore.ts:1-101`
- Modify: `src/storage/projectStore.test.ts:1-57`

**Interfaces:**
- Consumes:
  - `isItemColor` from `../model/colors`
  - `MAX_LAYOUTS` from `../model/layouts`
  - `LayoutVariant`, `Project` from `../model/types`
- Produces:
  - 기존 `STORAGE_KEY`, `saveProject`, `loadProject` 시그니처 유지 + `Item.color` 및 `Project.layouts`/`activeLayoutId` 검증·동기화

- [ ] **Step 1: 실패하는 단위 테스트 추가 (`src/storage/projectStore.test.ts`)**

기존 16개 테스트는 수정하지 않고 아래 테스트를 추가한다:
- `Item.color`가 유효한 값(`'blue'`)이면 왕복 저장된다.
- `Item.color`가 잘못된 값(`'neon'`)이면 `loadProject()`가 `null`을 반환한다.
- `layouts`(2개)와 유효한 `activeLayoutId`가 있으면 왕복 저장되고 `project.items`가 활성 배치안의 `items`와 일치한다.
- `layouts`가 빈 배열(`[]`), `MAX_LAYOUTS + 1`(6개), 중복 `id`, 빈 `name`, `activeLayoutId` 불일치, 또는 `layouts` 없이 `activeLayoutId`만 존재하면 모두 `null`을 반환한다.
- 저장된 `project.items`가 활성 배치안의 `items`와 어긋난 경우에도 `normalizeProject`가 활성 배치안의 `items`로 동기화한다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/storage/projectStore.test.ts`
Expected: FAIL

- [ ] **Step 3: `src/storage/projectStore.ts` 구현**

- `isItem`: `value.color !== undefined && !isItemColor(value.color)`이면 `false`.
- `isLayoutVariant(value)`: `isRecord(value)` && 비어 있지 않은 `id`/`name` 문자열 && `Array.isArray(value.items)` && `value.items.every(isItem)`.
- `isProject`:
  - `layouts === undefined && activeLayoutId === undefined`: 통과(구버전 `v1` 완전 유지).
  - 그 외: `Array.isArray(layouts)` && `1 <= layouts.length <= MAX_LAYOUTS` && 모두 `isLayoutVariant` && `new Set(layouts.map(l => l.id)).size === layouts.length` && `typeof activeLayoutId === 'string'` && `layouts.some(l => l.id === activeLayoutId)`.
- `normalizeProject`: 기존 `floorplan.calibration ?? null` 보정 유지 + `project.layouts !== undefined`이면 활성 배치안을 찾아 `items: active.items`로 동기화(`layouts`가 `undefined`인 구버전 객체에는 `layouts` 필드를 억지로 넣지 않는다).

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/storage/projectStore.test.ts; npm run lint`
Expected: PASS (기존 16개 + 신규 테스트 전체 통과)

- [ ] **Step 5: 커밋**

```sh
git add src/storage/projectStore.ts src/storage/projectStore.test.ts
git commit -m "feat(storage): validate item colors and multi-layout variants in v1 store"
```

---

### Task 3: `projectReducer` 가구 수정 · 배치안 CRUD · Undo/Redo 히스토리

**Files:**
- Modify: `src/state/projectReducer.ts:1-99`
- Modify: `src/state/projectReducer.test.ts:1-76`

**Interfaces:**
- Consumes:
  - `duplicateItem`, `rotateItem`, `updateItem`, `newId` from `../model/items`
  - `ItemUpdatePatch` from `../model/items`
  - `MAX_LAYOUTS`, `cloneItemsWithNewIds`, `duplicateLayoutName`, `getProjectLayouts`, `nextLayoutName`, `sanitizeLayoutName` from `../model/layouts`
  - `Calibration`, `Item`, `LayoutVariant`, `Project` from `../model/types`
- Produces:
  - `export const MAX_HISTORY = 50`
  - `export type State = { project: Project; selectedId: string | null; past: Project[]; future: Project[] }`
  - `export type Action` (기존 액션 + `updateItem` + `addLayout` + `duplicateLayout` + `switchLayout` + `renameLayout` + `deleteLayout` + `undo` + `redo`)
  - `export const initialState: State`
  - `export function projectReducer(state: State, action: Action): State`

- [ ] **Step 1: 실패하는 단위 테스트 추가 (`src/state/projectReducer.test.ts`)**

기존 10개 테스트는 수정하지 않고 아래 테스트를 추가한다:
- `updateItem`: 이름·가로·세로·색상이 수정되고 히스토리에 기록된다. 없는 id나 변경 없는 패치, 잘못된 크기는 원본 `state` 참조(`toBe`)를 반환하고 `past`에 쌓지 않는다.
- `moveItem`: 같은 좌표(`xCm`, `yCm` 동일)로 이동하면 `state` 참조 그대로 반환해 `past`가 늘어나지 않는다.
- 다중 배치안 CRUD:
  - `addLayout`: 빈 가구 목록의 새 배치안(`배치안 2`)이 추가·활성화되고 `selectedId`가 해제된다. 5개일 때 추가하면 무변경(`toBe`).
  - `duplicateLayout`: 현재 배치안 가구들이 새 id로 복제되어 `'배치안 1 복사'`가 활성화되고 원본 배치안 가구를 수정해도 복제본에 영향이 없다.
  - `switchLayout`: 다른 배치안으로 전환하면 `project.items`가 전환된 배치안 가구로 바뀌고 `selectedId`가 `null`이 되며 `past`는 변하지 않는다.
  - `renameLayout`: 유효한 이름으로 바뀌고 공백/동일 이름은 무변경.
  - `deleteLayout`: 2개 중 1개 삭제 시 인접 배치안 활성화; 1개뿐일 때 삭제 시 무변경(`toBe`).
  - `layouts`가 활성화된 상태에서 `addItem`/`moveItem`/`rotateItem`/`updateItem`/`deleteItem`을 실행하면 `project.items`와 활성 `layout.items`가 항상 일치한다.
- Undo / Redo:
  - 가구 추가 → 이동 → 수정 → 삭제 후 연속 `undo`로 역순 복원, `redo`로 재적용, 중간에 새 편집 시 `future` 초기화.
  - 배치안 삭제(`deleteLayout`) 후 `undo`하면 삭제된 배치안과 그 가구들이 복원된다.
  - `MAX_HISTORY = 50`: 55회 편집 후 `past.length === 50`.
  - `setFloorplan` 및 `load` 실행 시 `past`와 `future`가 모두 `[]`로 초기화된다.
  - `undo`/`redo` 후 `selectedId`가 복원된 `project.items`에 없으면 `null`, 있으면 유지된다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/state/projectReducer.test.ts`
Expected: FAIL

- [ ] **Step 3: `src/state/projectReducer.ts` 구현**

- 내부 헬퍼:
  - `withItems(project: Project, items: Item[]): Project`: `project.layouts === undefined`이면 `{ ...project, items }`, 있으면 활성 `activeLayoutId` 항목의 `items`도 함께 갱신해 `{ ...project, items, layouts }`.
  - `commit(state: State, nextProject: Project, selectedId: string | null): State`: `past = [...state.past, state.project].slice(-MAX_HISTORY)`, `future = []`.
  - `resolveSelectedId(project: Project, selectedId: string | null): string | null`: `selectedId !== null && project.items.some(i => i.id === selectedId) ? selectedId : null`.
- `addLayout` / `duplicateLayout` / `renameLayout` / `deleteLayout` 시 `getProjectLayouts(state.project)`로 현재 배치안 목록을 정규화한 뒤 변경된 `layouts`, `activeLayoutId`, `items`를 `commit(...)`한다.
- `setFloorplan`: `past: []`, `future: []`, `selectedId: null` (기존처럼 `items`와 `layouts`는 유지하고 `floorplan`만 교체).
- `load`: `{ project: action.project, selectedId: null, past: [], future: [] }`.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/state/projectReducer.test.ts; npm run lint`
Expected: PASS (기존 10개 + 신규 테스트 전체 통과)

- [ ] **Step 5: 커밋**

```sh
git add src/state/projectReducer.ts src/state/projectReducer.test.ts
git commit -m "feat(state): add item update, multi-layout actions, and undo/redo history"
```

---

### Task 4: UI 컴포넌트 (`ItemToolbar`, `LayoutBar`, `TopBar`, `PlanCanvas`)

**Files:**
- Modify: `src/components/ItemToolbar.tsx:1-28`
- Create: `src/components/ItemToolbar.test.tsx`
- Create: `src/components/LayoutBar.tsx`
- Create: `src/components/LayoutBar.test.tsx`
- Modify: `src/components/TopBar.tsx:1-92`
- Modify: `src/components/PlanCanvas.tsx:306-358`

**Interfaces:**
- Consumes:
  - `ITEM_COLORS`, `getItemColorStyle`, `resolveItemColor` from `../model/colors`
  - `footprintCm`, `isValidSize`, `ItemUpdatePatch` from `../model/items`
  - `MAX_LAYOUTS`, `MAX_LAYOUT_NAME_LENGTH`, `sanitizeLayoutName` from `../model/layouts`
  - `Item`, `ItemColor`, `LayoutVariant` from `../model/types`
- Produces:
  - `ItemToolbar`: `onUpdate?: (patch: ItemUpdatePatch) => void` 추가(기존 4개 prop 유지), 삭제 버튼에 `className="item-toolbar-delete"`
  - `LayoutBar`: `export type LayoutBarProps = { layouts: readonly LayoutVariant[]; activeLayoutId: string; disabled?: boolean; onSelect: (id: string) => void; onAdd: () => void; onDuplicate: () => void; onRename: (id: string, name: string) => void; onDelete: (id: string) => void }`
  - `TopBar`: 선택 props `canUndo?: boolean; canRedo?: boolean; onUndo?: () => void; onRedo?: () => void` 추가

- [ ] **Step 1: 실패하는 컴포넌트 DOM 테스트 작성 (`ItemToolbar.test.tsx`, `LayoutBar.test.tsx`)**

- `src/components/ItemToolbar.test.tsx`:
  - 기본 상태에서 수정 폼이 닫혀 있고 `'수정'`, `'회전 90°'`, `'복제'`, `'삭제'`(클래스 `item-toolbar-delete`)가 보인다.
  - `'수정'` 클릭 시 현재 가구 이름·가로·세로·색상(`aria-pressed="true"`)이 채워진 폼이 열린다.
  - 이름/치수/색상(`'파랑'`) 변경 후 `'적용'` 클릭 시 `onUpdate({ name: '큰 책상', wCm: 140, dCm: 70, color: 'blue' })`가 호출되고 폼이 닫힌다.
  - 가로에 `0` 또는 `1001` 입력 후 `'적용'` 클릭 시 `role="alert"`에 `'1~1000cm 사이로 입력해 주세요.'`가 표시되고 `onUpdate`는 호출되지 않는다.
  - `'취소'` 클릭 시 `onUpdate` 없이 폼이 닫힌다.
- `src/components/LayoutBar.test.tsx`:
  - `role="tablist"`에 모든 배치안이 `role="tab"`으로 렌더되고 활성 탭만 `aria-selected="true"`. 비활성 탭 클릭 시 `onSelect(id)` 호출.
  - 배치안 1개일 때 `'삭제'`는 `disabled === true`, `'+ 추가'`/`'복제'`는 활성.
  - 배치안 5개(`MAX_LAYOUTS`)일 때 `'+ 추가'`와 `'복제'`는 `disabled === true`, `'삭제'`는 활성.
  - `'이름 변경'` 클릭 → `aria-label="배치안 이름"` 입력에 `'창가 배치'` 입력 후 `'저장'` 클릭 → `onRename(activeId, '창가 배치')` 호출 후 폼 닫힘.
  - 이름 변경 중 빈 공백 제출은 무시되고, `Escape` 키 또는 `'취소'` 클릭 시 폼이 닫힌다.
  - `disabled={true}`일 때 모든 탭과 액션 버튼이 비활성화된다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/components/ItemToolbar.test.tsx src/components/LayoutBar.test.tsx`
Expected: FAIL

- [ ] **Step 3: `ItemToolbar.tsx`, `LayoutBar.tsx`, `TopBar.tsx`, `PlanCanvas.tsx` 구현**

- `src/components/ItemToolbar.tsx`:
  - 상단 행 `.item-toolbar-row`에 이름, 점유 치수, `수정`(토글, `onUpdate !== undefined`일 때 표시), `회전 90°`, `복제`, `삭제`(`className="item-toolbar-delete"`) 배치.
  - 수정 열기 시 현재 `item` 값(`item.name`, `String(item.wCm)`, `String(item.dCm)`, `resolveItemColor(item.color)`)으로 초안 초기화.
  - `<form className="item-toolbar-edit" onSubmit={...} noValidate>`: `aria-label="가구 이름"`, `aria-label="가구 가로cm"`, `aria-label="가구 세로cm"`, 6종 색상 스와치 버튼(`role="group" aria-label="가구 색상"`, 각 버튼 `aria-label={color.label}`, `aria-pressed={draftColor === color.id}`), 오류 문구(`role="alert"`), `'적용'`(submit), `'취소'`.
- `src/components/LayoutBar.tsx`:
  - `role="tablist" aria-label="배치안 목록"` 탭 목록 + 액션 버튼(`'+ 추가'`, `'복제'`, `'이름 변경'`, `'삭제'`).
  - 인라인 이름 변경 폼(`maxLength={MAX_LAYOUT_NAME_LENGTH}`, `aria-label="배치안 이름"`, `onKeyDown`에서 `Escape` 시 닫기, `sanitizeLayoutName`이 `null`이면 제출 무시).
- `src/components/TopBar.tsx`:
  - `onUndo !== undefined`일 때 `'실행 취소'`(`disabled={!canUndo}`), `onRedo !== undefined`일 때 `'다시 실행'`(`disabled={!canRedo}`) 버튼 렌더(기존 `PwaBanner.test.tsx`의 `TopBar` 테스트 영향 없음).
- `src/components/PlanCanvas.tsx`:
  - 가구 `<Rect>`에서 `const palette = getItemColorStyle(item.color)`를 사용해 `fill={selected ? palette.selectedFill : palette.fill}`, `stroke={selected ? palette.selectedStroke : palette.stroke}`로 변경.

- [ ] **Step 4: 테스트 및 린트 통과 확인**

Run: `npx vitest run src/components/ItemToolbar.test.tsx src/components/LayoutBar.test.tsx src/components/PwaBanner.test.tsx; npm run lint`
Expected: PASS

- [ ] **Step 5: 커밋**

```sh
git add src/components/ItemToolbar.tsx src/components/ItemToolbar.test.tsx src/components/LayoutBar.tsx src/components/LayoutBar.test.tsx src/components/TopBar.tsx src/components/PlanCanvas.tsx
git commit -m "feat(ui): add ItemToolbar inline editing, LayoutBar, undo buttons, and item colors"
```

---

### Task 5: `App.tsx` 통합 · `App.css` 스타일 · 통합 테스트 및 전체 검증

**Files:**
- Modify: `src/App.tsx:107-145,457-495,534-649`
- Modify: `src/App.css:40-70,418-485,636-681`
- Create: `src/App.editing.test.tsx`

**Interfaces:**
- Consumes:
  - `getProjectLayouts` from `./model/layouts`
  - `LayoutBar` from `./components/LayoutBar`
  - `ItemToolbar` (`onUpdate`), `TopBar` (`canUndo`, `canRedo`, `onUndo`, `onRedo`)
  - `projectReducer` (`updateItem`, `addLayout`, `duplicateLayout`, `switchLayout`, `renameLayout`, `deleteLayout`, `undo`, `redo`)
- Produces:
  - 전체 2단계 기능 통합(가구 수정·색상·Undo/Redo 버튼 및 단축키·배치안 A/B 바) 및 360px 반응형 스타일

- [ ] **Step 1: 실패하는 통합 테스트 `src/App.editing.test.tsx` 작성**

`createRoot` + `act` 패턴(`localStorage`에 축척 맞춘 평면도 시드)으로 아래 시나리오를 검증한다:
1. **가구 추가 → 인라인 수정(이름·가로·세로·색상) → `Ctrl+Z` 실행 취소 → `Ctrl+Y` / 상단 `'다시 실행'` 버튼 재실행:**
   - 프리셋 `'책상 120×60cm'` 클릭 → 툴바 `'수정'` 클릭 → 이름 `'작업 책상'`, 가로 `140`, 세로 `70`, 색상 `'파랑'` 선택 → `'적용'` 클릭 → `localStorage`에 수정된 가구(`color: 'blue'`) 저장 확인.
   - `window` `keydown` `Ctrl+Z` → 이전 값(`'책상'`, `120×60`, 기본 색)으로 복구.
   - `Ctrl+Shift+Z` 및 `'실행 취소'`/`'다시 실행'` 버튼 동작 확인.
2. **배치안 추가 · 복제 · 전환 · 이름 변경 · 삭제 및 영속성:**
   - `'배치안 1'`에 가구 1개 추가 → `'+ 추가'` 클릭 시 `'배치안 2'`가 빈 상태로 전환 → `'배치안 1'` 탭 클릭 시 가구 1개 복원 → `'복제'` 클릭 시 `'배치안 1 복사'`에 가구 1개 독립 존재 → `'삭제'` 후 `Ctrl+Z`로 복구.
   - 리마운트 후에도 `localStorage`에서 다중 배치안과 활성 배치안이 그대로 복원된다.
3. **단축키 격리:**
   - `<input>`에 포커스가 있는 상태에서 `Ctrl+Z`, 축척 맞추기(`mode === 'calibrate'`) 중 `Ctrl+Z`, 준비 모달 열림 중 `Ctrl+Z`는 모두 가구 상태를 되돌리지 않는다.

- [ ] **Step 2: 테스트 실패 확인**

Run: `npx vitest run src/App.editing.test.tsx`
Expected: FAIL

- [ ] **Step 3: `src/App.tsx` 통합 구현**

- `useReducer` 초기화: `saved === null ? initialState : { ...initialState, project: saved, selectedId: null }`.
- `const { layouts, activeLayoutId } = getProjectLayouts(state.project)`
- `const showLayoutBar = floorplan !== null || layouts.length > 1`
- `const canUndo = mode === 'edit' && state.past.length > 0`
- `const canRedo = mode === 'edit' && state.future.length > 0`
- `TopBar`에 `canUndo`, `canRedo`, `onUndo={() => dispatch({ type: 'undo' })}`, `onRedo={() => dispatch({ type: 'redo' })}` 전달.
- `PwaBanner` 아래(및 `calibrate`/`measure` 폼 위, `.app-body` 바깥)에 `showLayoutBar && <LayoutBar layouts={layouts} activeLayoutId={activeLayoutId} disabled={mode !== 'edit'} onSelect={...} onAdd={...} onDuplicate={...} onRename={...} onDelete={...} />` 렌더.
- `ItemToolbar`:
  - `key={`${selectedItem.id}:${selectedItem.name}:${selectedItem.wCm}:${selectedItem.dCm}:${selectedItem.color ?? 'purple'}`}`로 선택 변경 및 Undo/Redo 외부 변경 시 초안을 자동 초기화.
  - `onUpdate={patch => dispatch({ type: 'updateItem', id: selectedItem.id, patch })}` 전달.
- `window` `keydown` `useEffect`:
  - `if (prepSource !== null) return` 유지.
  - `mode === 'edit'`이고 `!isEditableEventTarget(event.target)`이며 `(event.ctrlKey || event.metaKey) && !event.altKey`일 때:
    - `event.key.toLowerCase() === 'z' && !event.shiftKey`: `event.preventDefault(); dispatch({ type: 'undo' }); return`
    - `(event.key.toLowerCase() === 'z' && event.shiftKey) || (event.key.toLowerCase() === 'y' && !event.shiftKey)`: `event.preventDefault(); dispatch({ type: 'redo' }); return`
  - 기존 `Escape`, `R`, `Delete`/`Backspace` 로직 그대로 유지.

- [ ] **Step 4: `src/App.css` 스타일 추가 및 삭제 버튼 클래스 분리**

- `.top-bar button:disabled` 비활성 스타일 추가(`opacity: 0.45; cursor: not-allowed;`, 호버 효과 억제).
- 기존 `.item-toolbar button:last-child` 규칙을 `.item-toolbar .item-toolbar-delete`로 교체해 수정 폼 버튼이 빨간색이 되지 않도록 한다.
- `.item-toolbar-row`, `.item-toolbar-edit`, `.item-toolbar-edit-fields`, `.color-swatches`, `.color-swatch` 스타일 추가(스와치 44×44px 터치 영역 + 내부 22px 원형 색점 + 선택 시 링 강조).
- `.layout-bar`, `.layout-tabs`, `.layout-tab`, `.layout-tab[aria-selected='true']`, `.layout-actions`, `.layout-rename-form` 스타일 추가(안전영역 좌우 패딩, `flex-wrap: wrap`, 모든 버튼/탭 `min-height: 44px`, 360px 모바일에서 가로 스크롤 없음).

- [ ] **Step 5: 전체 테스트 · 린트 · 빌드 검증**

Run: `npm test; npm run lint; npm run build`
Expected:
- 기존 151개 + 2단계 신규 테스트 전체 통과
- `oxlint` 0 warnings, 0 errors
- `tsc -b && vite build` 성공(`pdfToImage` 동적 청크 유지)

- [ ] **Step 6: 커밋**

```sh
git add src/App.tsx src/App.css src/App.editing.test.tsx
git commit -m "feat(app): wire undo/redo, item inline editing, and multi-layout bar"
```
