# 배치해봄 2단계: 편집 완성도 설계

## 1. 목적과 배경

`배치해봄`은 1단계에서 평면도 준비(PDF 페이지 선택·자르기·회전·붙여넣기/드래그앤드롭)를 갖추었다. 하지만 가구를 실제로 여러 가지로 배치해 보는 과정에서 네 가지 핵심 불편이 남아 있다.

1. 가구를 실수로 삭제하거나 위치를 옮겼을 때 되돌릴 수 없다(Undo/Redo 부재).
2. 이미 배치한 가구의 이름이나 치수(가로·세로 cm)를 바꾸려면 삭제 후 다시 추가해야 한다.
3. 모든 가구가 같은 보라색 박스라 침실·가전·수납 등 용도 구분이 한눈에 되지 않는다.
4. 같은 평면도 위에서 "침대 창가 배치(안 A)"와 "침대 벽쪽 배치(안 B)"를 비교할 수 없다.

**핵심 목표:** 기존 `localStorage` `version: 1` 데이터와 100% 하위 호환을 유지하면서 **실행 취소/다시 실행(Undo/Redo), 배치된 가구 이름·치수·색상 인라인 수정, 같은 평면도 위 다중 배치안(A/B 비교)**을 추가해 반복 탐색과 수정 경험을 완성한다.

---

## 2. 목표 · 비목표 · 안티목표

### 목표 (Goals)
- **실행 취소 / 다시 실행 (Undo / Redo):** 가구 추가·이동·회전·복제·삭제·수정, 축척 변경, 배치안 추가·복제·이름 변경·삭제를 최대 50단계 메모리 히스토리로 되돌리고 다시 실행한다(`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` / `⌘Z` / `⌘⇧Z` + 상단 버튼).
- **가구 인라인 수정 · 색상 구분:** 선택 가구 툴바(`ItemToolbar`)의 `"수정"` 토글로 이름·가로cm·세로cm·색상(6종 팔레트)을 한 번에 수정해 단일 Undo 단계로 반영하고, 캔버스(`PlanCanvas`)에서 색상별로 구분 렌더링한다.
- **다중 배치안(A/B 비교):** 같은 평면도 이미지 1장을 공유하면서 최대 5개의 배치안(`배치안 1`~)을 탭으로 전환하고, 새 배치안 추가(빈 배치)·현재 배치안 복제·이름 변경·삭제(최소 1개 유지)를 지원한다.
- **기존 저장 데이터 100% 호환:** 기존 `baechi-haebom:project:v1` 데이터(`layouts`·`color` 필드 없음)를 손실 없이 그대로 불러오고, 새 필드가 들어간 데이터도 `localStorage` 5MB 한도 부담 없이 저장·복원한다.
- **모바일 360px & 접근성:** 배치안 바, 상단 실행 취소/다시 실행 버튼, 가구 수정 폼 및 색상 스와치 모두 44×44px 이상 터치 영역을 확보하고 360px 폭에서 가로 스크롤이 생기지 않는다.

### 비목표 (Non-Goals)
- IndexedDB 전환 또는 서로 다른 평면도 여러 개를 동시에 저장하는 다중 프로젝트 관리.
- `localStorage`에 Undo/Redo 히스토리를 영구 저장하는 것(새로고침 시 히스토리는 비워짐).
- 가구 잠금(Lock), 자석 스냅, 충돌 감지, 방향키 미세 이동, 프리셋 목록 확장(추후 별도 검토).
- PNG 내보내기 파일명 변경(`baechi-haebom.png` 유지).
- 외부 상태 관리·UI 라이브러리 추가.

### 안티목표 (Anti-Goals)
- 기존 사용자가 브라우저에 저장해 둔 `v1` 평면도·축척·가구 데이터가 업데이트 후 초기화되거나 깨지는 것.
- 평면도 base64 문자열을 히스토리 스택이나 배치안마다 복제해 메모리나 `localStorage` 5MB 용량을 소모하는 것.
- 준비 모달(`FloorplanPrepModal`)이 열려 있거나 `<input>`/`<textarea>`/`<select>`에 포커스가 있을 때 `Ctrl+Z`/`Ctrl+Y`가 브라우저 입력 실행 취소를 가로채 가구 상태를 바꾸는 것.
- 툴바에 입력 필드를 항상 펼쳐 두어 모바일 360px 화면에서 캔버스를 과도하게 가리는 것.
- 아무 값도 바뀌지 않은 이동·수정에서 빈 Undo 항목이 쌓이는 것.

---

## 3. 제약 조건

- **기존 프로젝트 제약 유지:** 서버·로그인·외부 API 없음(기존 OCR CDN 제외), 앱 이름 `배치해봄`, LH 로고 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음, 상대 경로 배포(`base: './'`), PNG 내보내기 파일명 `baechi-haebom.png` 유지.
- **저장소 키 및 스키마 호환:** 기존 키 `baechi-haebom:project:v1`과 `version: 1`을 유지한다. `layouts`, `activeLayoutId`, `Item.color`는 모두 선택 필드로 확장해 기존 `projectStore.test.ts` 및 구버전 JSON과 완전 호환한다.
- **의존성 제한:** 새 npm 패키지를 추가하지 않는다.
- **TypeScript / 린트 / 테스트 규칙:** `tsconfig.app.json`(`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`), `oxlint`(`react/rules-of-hooks`, `react/only-export-components`), Vitest + jsdom (`createRoot` + `act`)을 따른다. `src/` 아래 `node:*` import 금지, 타입 import는 `import type` 필수.

---

## 4. 구현 방식 비교 및 선택

### 검토한 방식

1. **방식 A: 기존 `version: 1` 하위 호환 확장 + `projectReducer` 메모리 히스토리 스택 — 채택**
   - `Project`에 선택 필드 `layouts?: LayoutVariant[]`, `activeLayoutId?: string`을, `Item`에 선택 필드 `color?: ItemColor`를 추가한다.
   - `project.items`는 항상 활성 배치안의 `items`와 동기화하고, `layouts`가 없는 구버전 데이터는 헬퍼(`getProjectLayouts`)가 단일 기본 배치안(`배치안 1`)으로 해석한다.
   - Undo/Redo(`past`, `future`, 최대 50단계)는 `projectReducer`의 `State` 안에서 메모리로만 관리한다.
   - **트레이드오프:** `project.items`와 활성 `layout.items`를 리듀서에서 항상 동기화해야 하지만, 기존 테스트·컴포넌트·저장 데이터와의 하위 호환이 완벽하고 변경 범위가 명확하다.
2. **방식 B: `version: 2` 스키마 전환 (`v1` 자동 마이그레이션) — 미채택**
   - `project.items`를 제거하고 `version: 2` + `layouts`로 단일화하는 방식.
   - **트레이드오프:** 장기 구조는 단순하지만 `project.items`와 `version: 1`에 의존하는 기존 테스트·호출부를 광범위하게 수정해야 하고 롤백 호환이 끊긴다.
3. **방식 C: IndexedDB 전환으로 다중 평면도 프로젝트까지 통합 관리 — 미채택**
   - **트레이드오프:** 여러 평형 도면을 저장할 수 있지만 동기식 초기화(`useReducer` + `loadProject`)를 전면 비동기화해야 해 2단계 목표 대비 범위와 위험도가 과도하다.

### 채택 이유
2단계의 본질은 **현재 평면도 위에서의 빠른 편집과 배치안 비교**다. 방식 A는 평면도 1장 참조를 공유해 `localStorage` 5MB 제약을 안전하게 지키면서, 기존 저장본과 테스트를 깨뜨리지 않고 가장 깔끔하게 Undo/Redo·가구 수정·색상·배치안 전환을 통합한다.

---

## 5. 상세 설계

### 5.1 가구 색상 팔레트 및 모델 (`src/model/types.ts`, `src/model/colors.ts`, `src/model/items.ts`)

- **색상 타입 (`ItemColor`):** `'purple' | 'blue' | 'green' | 'orange' | 'pink' | 'gray'` (6종).
- **기본값:** `DEFAULT_ITEM_COLOR: ItemColor = 'purple'`. `Item.color`가 `undefined`이면 `'purple'`로 해석한다.
- **팔레트 정의 (`src/model/colors.ts`):**
  - `purple` (`보라`): fill `rgba(124, 58, 237, 0.16)`, selectedFill `rgba(124, 58, 237, 0.34)`, stroke `#7c3aed`, selectedStroke `#4c1d95`, swatch `#7c3aed` (기존 캔버스 색상과 정확히 동일)
  - `blue` (`파랑`): fill `rgba(37, 99, 235, 0.16)`, selectedFill `rgba(37, 99, 235, 0.34)`, stroke `#2563eb`, selectedStroke `#1e3a8a`, swatch `#2563eb`
  - `green` (`초록`): fill `rgba(22, 163, 74, 0.16)`, selectedFill `rgba(22, 163, 74, 0.34)`, stroke `#16a34a`, selectedStroke `#14532d`, swatch `#16a34a`
  - `orange` (`주황`): fill `rgba(234, 88, 12, 0.16)`, selectedFill `rgba(234, 88, 12, 0.34)`, stroke `#ea580c`, selectedStroke `#7c2d12`, swatch `#ea580c`
  - `pink` (`분홍`): fill `rgba(219, 39, 119, 0.16)`, selectedFill `rgba(219, 39, 119, 0.34)`, stroke `#db2777`, selectedStroke `#831843`, swatch `#db2777`
  - `gray` (`회색`): fill `rgba(71, 85, 105, 0.16)`, selectedFill `rgba(71, 85, 105, 0.34)`, stroke `#475569`, selectedStroke `#1e293b`, swatch `#475569`
- **헬퍼:** `isItemColor(value: unknown): value is ItemColor`, `resolveItemColor(color?: ItemColor): ItemColor`, `getItemColorStyle(color?: ItemColor): ItemColorStyle`.
- **`Item` 확장 (`src/model/types.ts`):**
  - `color?: ItemColor` 추가. 기존 `createItem`은 `color`를 생략하거나 기본값을 유지해 기존 단위 테스트 계약을 보존한다.
- **`updateItem(item, patch)` (`src/model/items.ts`):**
  - `patch: { name: string; wCm: number; dCm: number; color: ItemColor }`.
  - `isValidSize(patch.wCm, patch.dCm)`가 거짓이면 원본 `item`을 그대로 반환한다.
  - `name`은 `trim()` 후 빈 문자열이면 `'가구'`로 대체한다.
  - 최종 `name`, `wCm`, `dCm`, `resolveItemColor(color)`가 모두 기존과 같으면 원본 `item` 참조를 그대로 반환해 불필요한 상태 변경·Undo 항목 생성을 막는다.

### 5.2 다중 배치안 모델과 저장소 호환 (`src/model/types.ts`, `src/model/layouts.ts`, `src/storage/projectStore.ts`)

- **타입 (`src/model/types.ts`):**
  ```ts
  export type LayoutVariant = {
    id: string
    name: string
    items: Item[]
  }

  export type Project = {
    version: 1
    floorplan: Floorplan | null
    items: Item[]
    layouts?: LayoutVariant[]
    activeLayoutId?: string
  }
  ```
- **상수 및 순수 헬퍼 (`src/model/layouts.ts`):**
  - `DEFAULT_LAYOUT_ID = 'layout-1'`, `DEFAULT_LAYOUT_NAME = '배치안 1'`
  - `MAX_LAYOUTS = 5`, `MAX_LAYOUT_NAME_LENGTH = 24`
  - `getProjectLayouts(project: Project): { layouts: LayoutVariant[]; activeLayoutId: string }`:
    - `project.layouts`가 없거나 비어 있으면 `[{ id: DEFAULT_LAYOUT_ID, name: DEFAULT_LAYOUT_NAME, items: project.items }]`와 `DEFAULT_LAYOUT_ID` 반환.
    - 있으면 `project.activeLayoutId`가 존재하는지 확인(없으면 첫 번째 id).
  - `nextLayoutName(layouts: LayoutVariant[]): string`: 기존 이름과 겹치지 않는 가장 작은 `배치안 N`(N ≥ 1) 반환.
  - `duplicateLayoutName(sourceName: string, layouts: LayoutVariant[]): string`: `MAX_LAYOUT_NAME_LENGTH` 이내에서 `` `${sourceName} 복사` ``(중복 시 `복사 2`, `복사 3`...) 생성.
  - `cloneItemsWithNewIds(items: Item[]): Item[]`: 배치안 복제 시 각 가구에 `newId()`를 새로 부여해 배치안 간 id 충돌을 방지.
  - `sanitizeLayoutName(raw: string): string | null`: `trim().slice(0, MAX_LAYOUT_NAME_LENGTH)`가 빈 문자열이면 `null`.
- **저장소 검증 (`src/storage/projectStore.ts`):**
  - `isItem`: 기존 필드 검증에 더해 `value.color !== undefined`이면 `isItemColor(value.color)`를 검사한다.
  - `isProject`: `value.layouts === undefined && value.activeLayoutId === undefined`이면 기존 구버전 데이터로 그대로 통과(불필요한 필드 주입 없이 기존 `projectStore.test.ts` 완전 유지).
  - `value.layouts !== undefined`이면 다음을 모두 만족해야 유효하다:
    - 배열이며 `1 <= length <= MAX_LAYOUTS`
    - 각 요소가 `{ id: non-empty string, name: non-empty string, items: Item[] }`이고 id가 중복되지 않음
    - `typeof value.activeLayoutId === 'string'`이며 `layouts`에 존재하는 id
  - `value.layouts === undefined`인데 `value.activeLayoutId !== undefined`이면 손상 데이터로 `null` 반환.
  - `normalizeProject`: `layouts`가 존재하는 경우 `project.items`를 활성 배치안의 `items`와 일치시켜 동기화를 보장한다.

### 5.3 리듀서 및 Undo/Redo 히스토리 (`src/state/projectReducer.ts`)

- **상태 (`State`):**
  ```ts
  export const MAX_HISTORY = 50

  export type State = {
    project: Project
    selectedId: string | null
    past: Project[]
    future: Project[]
  }
  ```
  `initialState = { project: { version: 1, floorplan: null, items: [] }, selectedId: null, past: [], future: [] }`.
- **추가 액션 (`Action`):**
  - `{ type: 'updateItem'; id: string; patch: { name: string; wCm: number; dCm: number; color: ItemColor } }`
  - `{ type: 'addLayout' }` — `layouts.length >= MAX_LAYOUTS`이면 무변경. 빈 `items: []`로 새 배치안 추가 후 활성화, `selectedId: null`.
  - `{ type: 'duplicateLayout' }` — `layouts.length >= MAX_LAYOUTS`이면 무변경. 현재 활성 배치안의 `items`를 새 id로 복제해 새 배치안 추가 후 활성화, `selectedId: null`.
  - `{ type: 'switchLayout'; id: string }` — 존재하는 다른 배치안으로 전환하고 `project.items`를 해당 배치안의 `items`로 교체, `selectedId: null`.
  - `{ type: 'renameLayout'; id: string; name: string }` — 유효한 이름이고 기존과 다르면 이름 변경.
  - `{ type: 'deleteLayout'; id: string }` — `layouts.length <= 1`이면 무변경. 대상 삭제 후 삭제된 위치의 이전(또는 첫 번째) 배치안을 활성화하고 `selectedId: null`.
  - `{ type: 'undo' }` / `{ type: 'redo' }`
- **배치안 동기화 규칙:**
  - `project.layouts`가 이미 존재할 때 `addItem`, `moveItem`, `rotateItem`, `duplicateItem`, `deleteItem`, `updateItem`이 실행되면 `project.items`와 활성 배치안의 `layout.items`를 함께 갱신한다.
  - `project.layouts`가 아직 `undefined`인 단일 기본 배치안 상태에서는 기존과 동일하게 `project.items`만 갱신하다가, 최초 배치안 작업(`addLayout` / `duplicateLayout` / `renameLayout`) 시 `layouts` 배열이 초기화된다.
- **히스토리 정책:**
  - **기록 대상 (실제 변경 발생 시 `past`에 이전 `state.project` push, 최대 `MAX_HISTORY = 50`, `future = []`):**
    `setScale`, `addItem`, `moveItem`(좌표가 실제로 바뀐 경우), `rotateItem`, `duplicateItem`, `deleteItem`, `updateItem`(실제로 바뀐 경우), `addLayout`, `duplicateLayout`, `renameLayout`(실제로 바뀐 경우), `deleteLayout`.
  - **히스토리 초기화 (`past = []`, `future = []`):**
    `setFloorplan`, `load` — 이전 평면도 base64 참조가 히스토리에 남는 것을 방지한다.
  - **히스토리 미기록(유지):**
    `select`, `switchLayout`.
  - **`undo` / `redo` 동작:**
    - `undo`: `past`가 비어 있으면 무변경. `previous = past[past.length - 1]`, `future = [state.project, ...state.future].slice(0, MAX_HISTORY)`. `selectedId`는 `previous.items`에 그대로 있으면 유지하고 없으면 `null`.
    - `redo`: `future`가 비어 있으면 무변경. `next = future[0]`, `past = [...state.past, state.project].slice(-MAX_HISTORY)`. `selectedId`도 존재 여부 검사 후 유지/해제.
  - `floorplan` 객체 참조는 가구/배치안 수정 시 복사하지 않고 그대로 유지되므로 메모리 오버헤드가 극히 작다.

### 5.4 UI 구성과 인터랙션

#### 1) 상단 바 (`TopBar.tsx`)
- `canUndo`, `canRedo`, `onUndo`, `onRedo` optional props 추가(기존 호출·테스트 호환).
- 버튼 문구: `'실행 취소'`, `'다시 실행'` (`disabled={!canUndo}` / `disabled={!canRedo}`, 44×44px 터치 영역).
- `mode !== 'edit'`(축척 맞추기·치수 재기 중)에는 두 버튼을 비활성화하거나 클릭 시 편집 충돌을 방지한다(결론: `mode !== 'edit'`일 때 비활성화해 축척/측정 조작 중 뒤쪽 가구가 의도치 않게 되돌려지는 혼란을 차단한다).

#### 2) 배치안 전환 바 (`src/components/LayoutBar.tsx`)
- 노출 조건: `floorplan !== null || layouts.length > 1`. (`mode !== 'edit'`일 때는 탭 전환·수정을 잠시 비활성화해 축척/측정 모드와 충돌을 막는다.)
- 구성:
  - `role="tablist"` `aria-label="배치안 목록"`: 각 배치안 버튼(`role="tab"`, `aria-selected={layout.id === activeLayoutId}`).
  - 액션 버튼(모두 44px 이상):
    - `'+ 추가'` (`disabled={layouts.length >= MAX_LAYOUTS || disabled}`)
    - `'복제'` (`disabled={layouts.length >= MAX_LAYOUTS || disabled}`)
    - `'이름 변경'` (`disabled={disabled}`) → 클릭 시 인라인 이름 편집 폼(`<input aria-label="배치안 이름" maxLength={24}>` + `'저장'` + `'취소'`, `Esc` 취소, 빈 값 제출 시 무시/유지)
    - `'삭제'` (`disabled={layouts.length <= 1 || disabled}`)
- 모바일 360px 대응: `flex-wrap: wrap`으로 자연스럽게 줄바꿈하며 가로 스크롤이 생기지 않는다.

#### 3) 선택 가구 툴바 인라인 수정 (`ItemToolbar.tsx`)
- 기존 props에 `onUpdate: (patch: { name: string; wCm: number; dCm: number; color: ItemColor }) => void` 추가.
- `App.tsx`에서 `<ItemToolbar key={selectedItem.id} ... />`로 렌더해 다른 가구를 선택하면 편집 상태와 초안 값이 자동 초기화된다.
- 기본 상태: `이름` · `점유 W×Dcm` · `[수정]` · `[회전 90°]` · `[복제]` · `[삭제]`.
- `[수정]` 클릭 시(토글) 툴바 하단에 인라인 편집 폼 표시:
  - `이름`(`aria-label="가구 이름"`), `가로cm`(`aria-label="가구 가로cm"`), `세로cm`(`aria-label="가구 세로cm"`)
  - `색상` 팔레트(`role="group"` `aria-label="가구 색상"`): 6종 원형 스와치 버튼(`aria-pressed={draftColor === color}`, `aria-label={label}`, 최소 44×44px 터치 영역)
  - 유효성 오류: `isValidSize(wCm, dCm)` 실패 시 `'1~1000cm 사이로 입력해 주세요.'` (`role="alert"`) 표시
  - `[적용]`(submit) · `[취소]`
  - 폼 제출 성공 시 `onUpdate` 호출 후 편집 폼 자동 닫기.

#### 4) 캔버스 색상 렌더링 (`PlanCanvas.tsx`)
- 각 가구 `<Rect>`에서 `const palette = getItemColorStyle(item.color)`를 조회해 `fill={selected ? palette.selectedFill : palette.fill}`, `stroke={selected ? palette.selectedStroke : palette.stroke}` 적용.
- PNG 내보내기 시 선택이 해제되므로 각 가구의 지정된 색상이 그대로 선명하게 내보내진다.

#### 5) 전역 단축키 (`App.tsx`)
- `prepSource !== null` 또는 `mode !== 'edit'` 또는 `isEditableEventTarget(event.target)`이면 Undo/Redo 단축키를 가로채지 않는다.
- `(event.ctrlKey || event.metaKey) && !event.altKey`:
  - `key.toLowerCase() === 'z' && !event.shiftKey`: `event.preventDefault()`, `dispatch({ type: 'undo' })`
  - `(key.toLowerCase() === 'z' && event.shiftKey) || (key.toLowerCase() === 'y' && !event.shiftKey)`: `event.preventDefault()`, `dispatch({ type: 'redo' })`

---

## 6. 검증 전략

- **순수 모듈 단위 테스트 (Vitest):**
  - `src/model/colors.test.ts`: 6종 팔레트 조회, 기본값 `'purple'` 폴백, `isItemColor` 유효/무효 검사.
  - `src/model/items.test.ts`: `updateItem` 정상 수정, 빈 이름 `'가구'` 폴백, 유효 범위 밖 크기 무시, 변경 없는 패치 시 참조 동일 유지.
  - `src/model/layouts.test.ts`: `getProjectLayouts` 단일/다중 해석, `nextLayoutName` 최소 미사용 번호, `duplicateLayoutName` 중복 접미사 및 길이 제한, `cloneItemsWithNewIds` 새 id 생성, `sanitizeLayoutName`.
  - `src/storage/projectStore.test.ts`: 기존 16개 테스트 전부 유지 + `color` 포함 가구 왕복 저장·잘못된 `color` 거부 + 다중 `layouts` 왕복 저장·빈 배열/초과(6개)/중복 id/불일치 `activeLayoutId` 거부 + `normalizeProject`의 `project.items` 동기화.
  - `src/state/projectReducer.test.ts`: 기존 10개 테스트 전부 유지 + `updateItem` · 다중 배치안 CRUD(`addLayout`/`duplicateLayout`/`switchLayout`/`renameLayout`/`deleteLayout`, 최대 5개·최소 1개 가드) + Undo/Redo(가구 편집·배치안 삭제 복구, `MAX_HISTORY = 50` 상한, 무변경 액션 미기록, `setFloorplan`/`load` 시 히스토리 초기화, `select`/`switchLayout` 미기록, `selectedId` 존재 보정).
- **컴포넌트 · 통합 테스트 (Vitest + jsdom, `createRoot` + `act`):**
  - `src/components/ItemToolbar.test.tsx`: 수정 폼 열기/닫기, 이름·치수·색상 변경 후 `onUpdate` 호출, 잘못된 크기(0/1001) 오류 표시, 취소 시 미반영.
  - `src/components/LayoutBar.test.tsx`: 탭 전환, 추가/복제 최대 5개 비활성, 이름 변경 인라인 폼·빈 이름 방어·`Esc` 취소, 1개일 때 삭제 비활성.
  - `src/App.editing.test.tsx`: 가구 추가→수정(이름·치수·색상)→`Ctrl+Z`/`Ctrl+Y` 및 상단 버튼 복원/재실행, 배치안 추가·복제·전환 시 각 배치안 독립 가구 유지 및 `localStorage` 영속성, 입력창 포커스·모달 열림·`calibrate` 모드 중 `Ctrl+Z` 차단.
- **정적 검사 및 빌드 확인:**
  - `npm test`, `npm run lint`, `npm run build` 모두 통과.

---

## 7. 구현자에게 맡기는 사항

- `.layout-bar`, `.item-toolbar-edit`, `.color-swatches`의 세부 패딩·배경·활성 탭 강조 스타일(기존 `--surface`, `--border`, `--accent`, `--accent-bg`, 44px 터치 영역 규칙과 360px 무가로스크롤 준수).
- `TopBar`에서 `실행 취소`/`다시 실행` 버튼의 정확한 배치 순서(기존 버튼 그룹과 조화롭게 배치).
- `ItemToolbar` 내 편집 폼이 모바일 360px에서 캔버스 상단 중앙에 자연스럽게 감싸지도록 하는 세부 반응형 규칙.
