# 배치해봄 3단계: 문 열림/여유 공간 표시 및 캔버스 줌/팬 설계

## 1. 목적과 배경

LH 소형 임대주택(16㎡~46㎡)에 가구를 배치할 때 가장 흔한 시행착오는 두 가지다.

1. 가구 본체 치수만 맞춰 넣었다가 실제 입주 후 **냉장고·옷장·세탁기 문이 안 열리거나, 책상 의자를 뺄 공간이 없거나, 방문·현관문이 가구에 부딪히는 문제**.
2. 360px 모바일 화면이나 좁은 랩톱 창에서 도면이 컨테이너 폭에 고정되어 있어 **치수선 눈금에 축척 점을 정밀하게 찍거나 작은 가구를 미세 배치하기 어려운 문제**.

**핵심 목표:**
1. 기존 `Item` 모델에 하위 호환되는 선택 필드로 **가구 앞쪽 여유 공간(점선 영역)**과 **방문·현관문 열림 반경(90° 부채꼴)**을 추가해 배치안·Undo/Redo·`v1` 저장소와 자연스럽게 통합한다.
2. `PlanCanvas`에 **Konva 네이티브 줌/팬(100%~500%, 휠·핀치·배경 드래그·플로팅 버튼)**을 도입해 확대 상태에서도 정밀한 눈금 자석·배치·전체 원본 해상도 PNG 내보내기가 동작하게 한다.
3. 2단계 리뷰에서 확인된 `LayoutBar` 이름 변경 폼 자동 닫기 보완을 함께 반영한다.

---

## 2. 목표 · 비목표 · 안티목표

### 목표 (Goals)
- **가구 앞쪽 여유 공간 (`clearanceCm`):** 선택 가구 수정 폼에서 앞쪽 여유 공간(`0~200cm`, 빠른 프리셋 `없음 / 50 / 60 / 70 / 90cm` + 직접 입력)을 지정하면 가구 정면(`+y`, 회전 연동)에 앞면 표시선과 점선 여유 영역(`+60cm` 라벨)을 그린다. 상단 `"여유 공간"` 체크박스로 모든 가구의 여유 공간 표시를 일괄 켜고 끌 수 있다.
- **방문·현관문 열림 반경 (`kind: 'door'`):** `FurniturePanel`의 `"문 열림"` 섹션에서 `"방문 열림 80cm"`, `"현관문 열림 90cm"`를 1클릭 추가하고, 캔버스에서 90° 부채꼴 열림 호 + 문짝 선 + 경첩 점으로 표시한다. `ItemToolbar`에서 `좌/우 반전`(경첩 좌↔우, 단일 Undo 단계), `회전 90°`, 문 폭·이름·색상 수정, 복제, 삭제를 지원한다.
- **Konva 네이티브 줌/팬 (`100%`~`500%`) 및 뷰포트 맞춤 캔버스:**
  - 100% 기본 배율에서 평면도 전체가 현재 화면의 가용 폭·높이 안에 딱 맞게 들어오도록 뷰포트 맞춤 캔버스(`baseView = Math.min(availW / widthPx, availH / heightPx)`)로 표시해 페이지 세로 스크롤과 휠 줌 충돌을 제거한다.
  - 데스크톱 마우스 휠(포인터 위치 중심 즉시 줌), 모바일 두 손가락 핀치 줌(중점 중심 줌+이동), 확대(`zoom > 1`) 시 빈 배경 드래그 팬, 캔버스 영역 우하단 플로팅 줌 컨트롤(`-`, `100%` 초기화, `+`, 44×44px 터치 영역)을 제공한다.
  - 확대할수록 축척/측정 핸들과 눈금 자석 반경은 화면 기준 크기를 유지해 픽셀 단위로 정밀해지며, 가구·여유 공간·문 라벨은 `baseView` 기준으로 도면과 함께 자연스럽게 확대된다.
  - 확대·이동 상태에서 새로 추가하는 가구와 문은 전체 도면 중앙이 아니라 **현재 화면에 보이는 뷰포트 중심**(도면 경계 내 클램프)에 배치된다(100% 기본 배율에서는 기존과 동일한 평면도 중앙).
- **줌/팬 독립 PNG 내보내기:** 어떤 줌/팬 상태에서도 `"PNG 내보내기"`는 전체 평면도 원본 해상도(100% 기준)로 출력하고, 내보내기 후 사용자의 현재 줌/팬 화면을 유지한다.
- **`v1` 저장소 하위 호환:** 기존 저장본(`kind`, `clearanceCm`, `hinge` 없음) 및 기존 테스트(`FURNITURE_PRESETS` 5개 등)가 깨지지 않는다.
- **`LayoutBar` 소규모 보완:** 다른 배치안 탭 전환 시 또는 `disabled`(축척/측정 모드) 진입 시 열려 있던 이름 변경 폼을 자동으로 닫거나 숨긴다.

### 비목표 (Non-Goals)
- 자동 충돌/겹침 감지 경고 또는 벽면 인식 알고리즘.
- 3D 뷰, 자유 각도(1° 단위) 회전, 미니맵.
- 줌/팬 카메라 위치나 `"여유 공간"` 토글 상태를 `localStorage`나 Undo 히스토리에 영구 저장하는 것(화면 세션 전용 상태).
- 외부 줌/제스처 라이브러리 추가.

### 안티목표 (Anti-Goals)
- 확대·이동 상태에서 `"PNG 내보내기"`를 눌렀을 때 확대된 일부 영역만 잘린 PNG가 저장되는 것.
- 확대 상태에서 배경을 드래그해 이동(팬)하다가 손을 뗄 때 실수로 축척 점 A/B가 찍히거나 선택된 가구가 해제되는 것.
- 두 손가락 핀치 줌 중 브라우저 페이지 전체 확대가 함께 발생하거나 핀치 종료 시 엉뚱한 탭 이벤트가 발동하는 것.
- 가구 앞쪽 점선 여유 공간이 포인터 이벤트를 가로채 인접한 다른 가구나 배경 선택을 방해하는 것.
- `"여유 공간"` 토글을 껐을 때 배치해 둔 방문/현관문 오브젝트 자체가 화면에서 사라져 선택·삭제할 수 없게 되는 것.
- 확대·이동 상태에서 가구나 축척 핸들을 끌 때 `dragBoundFunc`가 `zoom=1, x=0` 기준 좌표로 잘못 잘라내어 도면 일부 영역으로 드래그할 수 없게 되는 것.

---

## 3. 제약 조건

- **기존 프로젝트 제약 유지:** 서버·로그인·외부 API 없음(기존 OCR CDN 제외), 앱 이름 `배치해봄`, LH 로고 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음, `base: './'` 유지, PNG 파일명 `baechi-haebom.png` 유지.
- **저장소 키 및 스키마 호환:** `baechi-haebom:project:v1`, `version: 1` 유지. `Item.kind`, `Item.clearanceCm`, `Item.hinge`는 모두 선택 필드로 확장한다.
- **기존 테스트 계약 유지:** `FURNITURE_PRESETS` 길이 5 및 기존 `createItem` 반환 구조(기본 가구 호출 시 불필요한 optional 필드 미주입)를 유지해 기존 단위·통합 테스트 205개가 모두 그대로 통과해야 한다.
- **의존성 제한:** 새 npm 패키지를 추가하지 않는다(`react-konva`의 기존 `Wedge`, `Line`, `Circle`, `Rect`, `Text`, `Group`, `Stage` 활용).
- **TypeScript / 린트 / 테스트 규칙:** `tsconfig.app.json`(`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`), `oxlint`(`react/rules-of-hooks`, `react/only-export-components`), Vitest + jsdom (`createRoot` + `act`). 모든 버튼·스와치·줌 컨트롤 터치 영역 최소 `44×44px`.

---

## 4. 구현 방식 비교 및 선택

### 검토한 방식

1. **방식 A: `Item` 통합 확장(가구 여유 공간 + 방문 부채꼴) + Konva 네이티브 카메라 줌/팬 — 채택**
   - `Item`에 선택 필드 `kind?`, `clearanceCm?`, `hinge?`를 추가해 배치안 A/B·Undo/Redo·드래그·회전·복제·삭제·색상·`v1` 저장소를 재사용한다.
   - `PlanCanvas`가 `Camera { zoom, x, y }`와 순수 좌표 변환 모듈(`src/floorplan/camera.ts`)로 휠·핀치·배경 팬·버튼 줌을 네이티브 렌더링하고, PNG 내보내기 시 임시 카메라 리셋으로 전체 원본 해상도를 보장한다.
   - **트레이드오프:** Konva `Stage` 좌표계와 `dragBoundFunc`·핀치/팬 제스처 구분을 정밀하게 설계해야 하지만, 확대 시에도 도면·글자·핸들이 선명하고 배치안·Undo/Redo와의 중복 코드가 없다.
2. **방식 B: 가구 앞쪽 여유 공간만 지원(부채꼴 문 제외) + Konva 네이티브 줌/팬 — 미채택**
   - **트레이드오프:** 스키마와 UI가 약간 단순하지만 소형 임대주택에서 가장 잦은 방문·현관문 충돌 확인이 빠져 실효성이 떨어진다.
3. **방식 C: 여유 공간 + 방문 열림 지원 + 버튼 전용 단계 줌·스크롤 이동 — 미채택**
   - **트레이드오프:** 포인터 좌표 변환이 단순하지만 휠 줌과 모바일 핀치 줌이 없어 실제 사용성이 크게 떨어진다.

### 채택 이유
`Item` 통합 확장으로 도메인 복잡도를 최소화하면서 가구 문 열림과 방문 열림을 모두 지원하고, Konva 네이티브 카메라를 순수 수학 모듈로 분리해 정밀도·선명도·테스트 가능성을 동시에 확보한다.

---

## 5. 상세 설계

### 5.1 여유 공간 및 문 열림 도메인 모델 (`src/model/types.ts`, `src/model/items.ts`, `src/model/presets.ts`)

- **타입 (`src/model/types.ts`):**
  ```ts
  export type ItemKind = 'furniture' | 'door'
  export type DoorHinge = 'left' | 'right'

  export type Item = {
    id: string
    name: string
    wCm: number
    dCm: number
    xCm: number
    yCm: number
    rotation: Rotation
    color?: ItemColor
    kind?: ItemKind
    clearanceCm?: number
    hinge?: DoorHinge
  }
  ```
- **상수 · 판별 · 생성 · 수정 (`src/model/items.ts`):**
  - `MIN_CLEARANCE_CM = 0`, `MAX_CLEARANCE_CM = 200`
  - `CLEARANCE_PRESETS = [0, 50, 60, 70, 90] as const`
  - `isItemKind(value: unknown): value is ItemKind`
  - `isDoorHinge(value: unknown): value is DoorHinge`
  - `isValidClearance(cm: number): boolean` (`Number.isFinite(cm) && cm >= 0 && cm <= 200`)
  - `resolveItemKind(item: Pick<Item, 'kind'>): ItemKind` (`item.kind ?? 'furniture'`)
  - `resolveClearanceCm(item: Pick<Item, 'kind' | 'clearanceCm'>): number` (`item.kind === 'door' ? 0 : (item.clearanceCm ?? 0)`)
  - `resolveDoorHinge(item: Pick<Item, 'hinge'>): DoorHinge` (`item.hinge ?? 'left'`)
  - `createDoorItem(spec: { name: string; wCm: number; hinge?: DoorHinge }, at: { xCm: number; yCm: number }): Item`:
    - `{ id: newId(), name: spec.name, wCm: spec.wCm, dCm: spec.wCm, xCm: at.xCm, yCm: at.yCm, rotation: 0, color: 'gray', kind: 'door', hinge: spec.hinge ?? 'left' }`
  - `flipDoorHinge(item: Item): Item`:
    - `resolveItemKind(item) !== 'door'`이면 원본 참조 반환.
    - `hinge`를 `'left'` ↔ `'right'`로 전환.
  - `ItemUpdatePatch`: `{ name: string; wCm: number; dCm: number; color: ItemColor; clearanceCm?: number; hinge?: DoorHinge }`
    - `updateItem(item, patch)`:
      - `kind === 'door'`인 경우: `isValidSize(patch.wCm, patch.wCm)` 검사 후 `wCm`과 `dCm`을 모두 `patch.wCm`으로 맞추고, `hinge = patch.hinge ?? resolveDoorHinge(item)` 반영(`clearanceCm`은 저장하지 않음).
      - `kind === 'furniture'`인 경우: `isValidSize(patch.wCm, patch.dCm)` 및 `patch.clearanceCm !== undefined`일 때 `isValidClearance(patch.clearanceCm)` 검사(실패 시 원본 참조 반환). `clearanceCm`이 `0`이면 필드 생략 또는 `0` 정규화(일관성을 위해 `nextClearance === 0 ? undefined : nextClearance`로 저장).
      - 최종 속성(`name`, `wCm`, `dCm`, `color`, `clearanceCm`, `hinge`)이 모두 기존과 동일하면 원본 `item` 참조를 반환(불필요한 Undo 스냅샷 방지).
- **프리셋 (`src/model/presets.ts`):**
  - 기존 `FURNITURE_PRESETS` 5종 변경 없음.
  - `export type DoorPreset = { key: string; name: string; wCm: number; hinge: DoorHinge }`
  - `export const DOOR_PRESETS: DoorPreset[] = [`
    - `{ key: 'room-door', name: '방문 열림', wCm: 80, hinge: 'left' },`
    - `{ key: 'entry-door', name: '현관문 열림', wCm: 90, hinge: 'left' },`
  - `]`

### 5.2 저장소 검증 및 리듀서 (`src/storage/projectStore.ts`, `src/state/projectReducer.ts`)

- **`src/storage/projectStore.ts`:**
  - `isItem`: 기존 검사에 아래 3가지를 추가한다.
    - `value.kind === undefined || isItemKind(value.kind)`
    - `value.clearanceCm === undefined || (isFiniteNumber(value.clearanceCm) && isValidClearance(value.clearanceCm))`
    - `value.hinge === undefined || isDoorHinge(value.hinge)`
- **`src/state/projectReducer.ts`:**
  - 새 액션 `{ type: 'flipDoorHinge'; id: string }` 추가:
    - 대상이 없거나 `flipDoorHinge(current) === current`(일반 가구)이면 `state` 그대로 반환.
    - 변경 시 `commit(state, withItems(...), state.selectedId)`로 단일 Undo 단계 기록.

### 5.3 캔버스 카메라 순수 수학 (`src/floorplan/camera.ts`)

모든 줌·팬·핀치·좌표 변환·드래그 경계 계산을 Konva/DOM과 독립된 순수 함수로 분리한다.

- **상수 및 타입:**
  - `MIN_ZOOM = 1`, `MAX_ZOOM = 5`, `ZOOM_BUTTON_FACTOR = 1.25`, `WHEEL_ZOOM_FACTOR = 1.15`, `PAN_DRAG_THRESHOLD_PX = 6`
  - `export type Camera = { zoom: number; x: number; y: number }`
  - `export const DEFAULT_CAMERA: Camera = { zoom: 1, x: 0, y: 0 }`
- **순수 함수:**
  - `clampPan(pan: Point, zoom: number, stageW: number, stageH: number): Point`:
    - `zoom <= 1`이면 `{ x: 0, y: 0 }`.
    - 그 외 `x ∈ [stageW - stageW * zoom, 0]`, `y ∈ [stageH - stageH * zoom, 0]`.
  - `zoomAtPoint(camera: Camera, nextZoom: number, focalScreen: Point, stageW: number, stageH: number): Camera`:
    - `zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM)`, `ratio = zoom / camera.zoom`.
    - `raw = { x: focalScreen.x - (focalScreen.x - camera.x) * ratio, y: focalScreen.y - (focalScreen.y - camera.y) * ratio }`.
    - `{ zoom, ...clampPan(raw, zoom, stageW, stageH) }` 반환.
  - `panBy(camera: Camera, dx: number, dy: number, stageW: number, stageH: number): Camera`:
    - `camera.zoom <= 1`이면 `camera` 그대로 반환.
    - `{ zoom: camera.zoom, ...clampPan({ x: camera.x + dx, y: camera.y + dy }, camera.zoom, stageW, stageH) }`.
  - `pinchGestureCamera(startCamera: Camera, p1Start: Point, p2Start: Point, p1Now: Point, p2Now: Point, stageW: number, stageH: number): Camera`:
    - `dStart = Math.hypot(p2Start.x - p1Start.x, p2Start.y - p1Start.y)`. `dStart <= 0`이면 `startCamera` 반환.
    - `dNow = Math.hypot(p2Now.x - p1Now.x, p2Now.y - p1Now.y)`.
    - `midStart = { x: (p1Start.x + p2Start.x) / 2, y: (p1Start.y + p2Start.y) / 2 }`, `midNow = { x: (p1Now.x + p2Now.x) / 2, y: (p1Now.y + p2Now.y) / 2 }`.
    - `zoom = clamp(startCamera.zoom * (dNow / dStart), MIN_ZOOM, MAX_ZOOM)`, `ratio = zoom / startCamera.zoom`.
    - `raw = { x: midNow.x - (midStart.x - startCamera.x) * ratio, y: midNow.y - (midStart.y - startCamera.y) * ratio }`.
    - `{ zoom, ...clampPan(raw, zoom, stageW, stageH) }`.
  - `screenToImage(screenPt: Point, camera: Camera, baseView: number): Point`:
    - `scale = baseView * camera.zoom` → `{ x: (screenPt.x - camera.x) / scale, y: (screenPt.y - camera.y) / scale }`.
  - `clampDragPosToFloorplan(screenPos: Point, camera: Camera, baseView: number, floorplanW: number, floorplanH: number): Point`:
    - `scale = baseView * camera.zoom`.
    - `x`를 `[camera.x, camera.x + floorplanW * scale]`, `y`를 `[camera.y, camera.y + floorplanH * scale]`로 클램프.
  - `viewportCenterInImage(camera: Camera, baseView: number, stageW: number, stageH: number, floorplanW: number, floorplanH: number): Point`:
    - `screenToImage({ x: stageW / 2, y: stageH / 2 }, camera, baseView)` 결과를 `[0, floorplanW] × [0, floorplanH]`로 클램프해 반환한다(100% 기본 카메라에서는 `(floorplanW / 2, floorplanH / 2)`).
  - `isDefaultCamera(camera: Camera): boolean`: `camera.zoom <= MIN_ZOOM && camera.x === 0 && camera.y === 0`.

### 5.4 `PlanCanvas.tsx` 여유 공간 · 방문 렌더링 및 뷰포트 맞춤 줌/팬

- **Props 확장:**
  - `showClearance?: boolean` (기본 `true`) 추가.
  - `onViewChange`: 줌이 적용된 배율이 아니라 **100% 기준 `baseView`**를 보고한다(PNG 내보내기용).
  - `onViewportCenterChange?: (centerPx: Point) => void`: 현재 보이는 화면 중앙의 이미지 px 좌표(`viewportCenterInImage`)를 `App.tsx`의 ref에 보고해 확대·이동 중 가구/문 추가 시 화면 중앙에 배치되게 한다.
- **뷰포트 맞춤 캔버스 크기와 카메라 상태:**
  - `.app`은 뷰포트 높이(`100svh`) 안에서 레이아웃을 구성하고 `.app-canvas` / `.plan-canvas`가 남는 폭·높이를 채운다(극단적으로 낮은 가로 화면을 위해 `.plan-canvas`에 `min-height: 240px` 하한 유지).
  - `ResizeObserver`로 `.plan-canvas`의 `clientWidth`(`availW`)와 `clientHeight`(`availH`)를 함께 측정한다.
  - `baseView`: `availH > 0`이면 `Math.min(availW / floorplan.widthPx, availH / floorplan.heightPx)`, jsdom 등 `availH <= 0`인 환경에서는 기존 폭 맞춤 `availW / floorplan.widthPx`로 폴백한다.
  - `<Stage>` 크기는 100% 맞춤 도면 크기 자체(`stageW = floorplan.widthPx * baseView`, `stageH = floorplan.heightPx * baseView`)로 지정하고 `.plan-canvas` 내부에서 flexbox 중앙 정렬한다. 이로써:
    1. 100% 배율에서 도면 전체가 한 화면에 들어와 세로 스크롤과 휠 줌 충돌이 없다.
    2. `clampPan`과 PNG 내보내기에 좌우/상하 여백 레터박스가 전혀 끼지 않는다.
    3. `.plan-canvas` 우하단 `.zoom-controls`가 항상 현재 보이는 캔버스 우하단에 노출된다(모바일 하단 52px 시트·고지 문구와 겹치지 않음).
  - `camera` 상태(`DEFAULT_CAMERA`)를 `PlanCanvas` 내부에 두고, `imageDataUrl`이 바뀌면 `DEFAULT_CAMERA`로 초기화하며, 리사이즈 시에는 현재 `zoom`에 맞춰 `clampPan`으로 보정한다.
  - `effectiveScale = baseView * camera.zoom`.
  - `<Stage x={camera.x} y={camera.y} scaleX={effectiveScale} scaleY={effectiveScale} ...>`.
- **상대 크기 유지 vs 도면 비례 크기:**
  - **화면 기준 크기 유지 (`effectiveScale` 기준):** 축척·측정 핸들(`HANDLE_RADIUS`, `HANDLE_STROKE_WIDTH`, `HANDLE_HIT_STROKE`, `HANDLE_LABEL_FONT_SIZE`), 치수선(`SEGMENT_LINE_WIDTH`), 눈금 자석 반경(`MAGNET_RADIUS_SCREEN_PX`).
  - **도면 비례 유지 (`baseView` 기준):** 가구·여유 공간·문 라벨의 `fontSize` — 도면을 확대하면 글자도 함께 자연스럽게 커지고, 5.5의 동기식 `stage.toDataURL` PNG 내보내기에서도 줌 배율과 무관하게 항상 동일한 크기의 글자가 출력된다.
  - `handleStageClick`의 포인터 변환은 `screenToImage(pointer, camera, baseView)`로, 가구·핸들의 `dragBoundFunc`는 `clampDragPosToFloorplan(pos, camera, baseView, floorplan.widthPx, floorplan.heightPx)`로 통일한다.
- **줌/팬 제스처:**
  - **휠 줌 (`Stage.onWheel`):** `event.evt.preventDefault()`, `deltaY === 0` 무시, `deltaY < 0` 확대(`* WHEEL_ZOOM_FACTOR`), `deltaY > 0` 축소(`/ WHEEL_ZOOM_FACTOR`), 포인터 위치(없으면 캔버스 중앙) 기준 `zoomAtPoint`.
  - **핀치 줌 (`Stage.onTouchStart` / `onTouchMove` / `onTouchEnd`):**
    - 터치 2개 감지 시 `event.evt.preventDefault()`, 시작 카메라·두 터치 좌표(Stage 컨테이너 좌상단 기준 상대 좌표)를 기록하고 이동할 때마다 `pinchGestureCamera` 적용.
    - 핀치 진행 중에는 배경 팬과 `pointerclick`을 차단(`suppressClickRef`).
  - **배경 드래그 팬 (`Stage.onPointerDown` / `onPointerMove` / `onPointerUp`):**
    - `camera.zoom > 1`이고 단일 포인터이며 `event.target === stage || event.target.name() === 'floorplan'`일 때 팬 후보 시작.
    - 이동 거리가 `PAN_DRAG_THRESHOLD_PX`(6px)를 넘으면 팬 활성화(`didPanRef = true`), `panBy`로 카메라 이동.
    - `didPanRef`가 켜진 상태에서 발생하는 직후 `handleStageClick`을 1회 무시해 축척 점 오입력·선택 해제를 막는다.
- **플로팅 줌 컨트롤 (`.zoom-controls`):**
  - 캔버스 우하단(`position: absolute; right: 12px; bottom: 12px; z-index: 3`)에 배치, `role="group" aria-label="캔버스 확대 축소"`.
  - 버튼 3개(모두 최소 44×44px):
    - `'-'` (`aria-label="축소"`, `disabled={camera.zoom <= MIN_ZOOM}`)
    - `` `${Math.round(camera.zoom * 100)}%` `` (`aria-label="배율 초기화"`, `disabled={isDefaultCamera(camera)}`, 클릭 시 `DEFAULT_CAMERA`)
    - `'+'` (`aria-label="확대"`, `disabled={camera.zoom >= MAX_ZOOM}`)
- **가구 앞쪽 여유 공간 & 방문 렌더링:**
  - **가구 (`resolveItemKind(item) === 'furniture'`):**
    - 기존 `<Rect>` + `<Text>` 유지.
    - `showClearance && clearanceCm > 0`일 때:
      - 정면(`+y` 변) 굵은 구분선 `<Line points={[-wPx / 2, dPx / 2, wPx / 2, dPx / 2]} stroke={palette.selectedStroke} strokeWidth={3} listening={false} />`
      - 앞쪽 점선 여유 영역 `<Rect x={-wPx / 2} y={dPx / 2} width={wPx} height={clearancePx} fill={palette.fill} opacity={0.45} stroke={palette.stroke} strokeWidth={1.5} dash={[6, 4]} listening={false} />`
      - 여유 치수 라벨 `<Text x={-wPx / 2} y={dPx / 2} width={wPx} height={clearancePx} align="center" verticalAlign="middle" text={`+${clearanceCm}cm`} fontSize={clearanceFontSize} fill={palette.selectedStroke} listening={false} />`
  - **방문 (`resolveItemKind(item) === 'door'`):**
    - `r = wPx`, `hinge = resolveDoorHinge(item)`.
    - `hinge === 'left'`: 경첩 `(-r / 2, -r / 2)`, `<Wedge x={-r / 2} y={-r / 2} radius={r} angle={90} rotation={0} ... />`, 열린 문짝 `<Line points={[-r / 2, -r / 2, -r / 2, r / 2]} stroke={palette.selectedStroke} strokeWidth={3} listening={false} />`, 기준벽 `<Line points={[-r / 2, -r / 2, r / 2, -r / 2]} stroke={palette.stroke} strokeWidth={1.5} listening={false} />`, 경첩 원점 `<Circle x={-r / 2} y={-r / 2} radius={3.5} fill={palette.selectedStroke} listening={false} />`.
    - `hinge === 'right'`: 경첩 `(r / 2, -r / 2)`, `<Wedge x={r / 2} y={-r / 2} radius={r} angle={90} rotation={90} ... />`, 열린 문짝 `<Line points={[r / 2, -r / 2, r / 2, r / 2]} stroke={palette.selectedStroke} strokeWidth={3} listening={false} />`, 기준벽 `<Line points={[r / 2, -r / 2, -r / 2, -r / 2]} stroke={palette.stroke} strokeWidth={1.5} listening={false} />`, 경첩 원점 `<Circle x={r / 2} y={-r / 2} radius={3.5} fill={palette.selectedStroke} listening={false} />`.
    - 문 라벨 `<Text>` (`${item.name}\n${item.wCm}cm`, `listening={false}`).

### 5.5 PNG 내보내기 줌/팬 독립 처리 (`App.tsx`)

- `handleExport`에서 `stage.toDataURL` 호출 전:
  ```ts
  const prevPos = stage.position()
  const prevScale = { x: stage.scaleX(), y: stage.scaleY() }
  let dataUrl: string
  try {
    stage.position({ x: 0, y: 0 })
    stage.scale({ x: baseView, y: baseView })
    stage.batchDraw()
    const pixelRatio = baseView > 0 && Number.isFinite(baseView) ? Math.max(1, 1 / baseView) : 1
    dataUrl = stage.toDataURL({ pixelRatio })
  } finally {
    stage.position(prevPos)
    stage.scale(prevScale)
    stage.batchDraw()
  }
  ```
- 이로써 확대·이동 중에도 전체 평면도가 원본 해상도로 내보내지며, 완료 후 사용자의 화면 위치가 흔들리지 않는다.

### 5.6 UI 연동 (`TopBar`, `FurniturePanel`, `ItemToolbar`, `LayoutBar`)

- **`TopBar.tsx`:**
  - 선택 props `showClearance?: boolean; onShowClearanceChange?: (on: boolean) => void` 추가.
  - `onShowClearanceChange !== undefined`일 때 `'눈금 자석'` 체크박스 옆에 `'여유 공간'` 체크박스(44px 터치 영역) 표시.
- **`FurniturePanel.tsx`:**
  - 선택 prop `onAddDoor?: (spec: { name: string; wCm: number; hinge: DoorHinge }) => void` 추가.
  - 기존 가구 프리셋 아래(직접 입력 폼 위)에 `"문 열림"` 소제목과 `DOOR_PRESETS` 버튼(`방문 열림 80cm`, `현관문 열림 90cm`) 배치(모바일 하단 시트에서 클릭 시 기존과 같이 시트 자동 접힘).
- **`ItemToolbar.tsx`:**
  - 선택 prop `onFlipHinge?: () => void` 추가.
  - 일반 가구:
    - 상단 행에 기존 치수 외에 `clearanceCm > 0`이면 `` `여유 +${clearanceCm}cm` `` 함께 표시.
    - 수정 폼에 `앞쪽 여유cm`(`aria-label="앞쪽 여유cm"`, `0~200`) 숫자 입력 + 빠른 선택 버튼 `없음 / 50 / 60 / 70 / 90cm` 추가. 범위 밖(`0~200` 외)이면 `'여유 공간은 0~200cm 사이로 입력해 주세요.'` (`role="alert"`) 표시.
  - 문(`resolveItemKind(item) === 'door'`):
    - 상단 행 치수 표시를 `` `문 폭 ${item.wCm}cm (${hinge === 'left' ? '좌경첩' : '우경첩'})` ``로 표시하고 `'좌/우 반전'` 버튼(`onFlipHinge`) 표시.
    - 수정 폼에서는 `이름`, `문 폭cm`(`aria-label="문 폭cm"`), `색상 6종`만 표시(앞쪽 여유 공간 숨김).
  - `App.tsx`의 `ItemToolbar` `key`에 `clearanceCm`과 `hinge`를 포함해 Undo/Redo·반전 시 초안 불일치를 방지한다.
- **`LayoutBar.tsx` (2단계 리뷰 보완):**
  - 탭 클릭(`onSelect`) 시 `closeRename()`을 먼저 호출해 이전 배치안 이름 변경 폼이 남지 않게 한다.
  - `{renaming && !disabled && (...)}`로 축척/측정 모드 진입 시 이름 변경 폼을 즉시 숨긴다.

---

## 6. 검증 전략

- **순수 모듈 단위 테스트 (Vitest):**
  - `src/floorplan/camera.test.ts`: `clampPan`(zoom=1 원점 고정, zoom>1 경계 클램프), `zoomAtPoint`(포인터 기준 불변점 검증, `MIN_ZOOM`~`MAX_ZOOM` 클램프), `panBy`, `pinchGestureCamera`(확대·축소·동시 이동·거리 0 방어), `screenToImage`, `clampDragPosToFloorplan`.
  - `src/model/items.test.ts`: 기존 15개 유지 + `isValidClearance`, `createDoorItem`, `flipDoorHinge`(문 반전/가구 무변경), `updateItem`의 `clearanceCm`(0 정규화·범위 초과 거부·무변경 참조 유지) 및 문 `wCm===dCm` 동기화.
  - `src/storage/projectStore.test.ts`: 기존 25개 유지 + `clearanceCm`·`kind: 'door'`·`hinge` 왕복 저장 및 범위 초과(`-1`, `201`)·잘못된 `kind`/`hinge` 거부.
  - `src/state/projectReducer.test.ts`: 기존 25개 유지 + `flipDoorHinge`(문 반전·Undo 복구·일반 가구 무변경).
- **컴포넌트 · 통합 테스트 (Vitest + jsdom, `createRoot` + `act`):**
  - `src/components/ItemToolbar.test.tsx`: 기존 6개 유지 + 가구 앞쪽 여유 공간 프리셋(`60cm`)·직접 입력·범위 오류(`201`) + 문 오브젝트 `'좌/우 반전'` 버튼 및 문 폭 수정 폼.
  - `src/components/LayoutBar.test.tsx`: 기존 6개 유지 + 이름 변경 중 다른 탭 클릭·`disabled` 전환 시 폼 닫힘 검증.
  - `src/components/PlanCanvas.zoom.test.tsx`: 줌 `+`/`-`/`100%` 버튼 배율 변경·경계 비활성, 휠 줌, 새 평면도 시 `100%` 리셋 검증.
  - `src/App.clearanceZoom.test.tsx`:
    - `FurniturePanel`에서 `'방문 열림 80cm'` 추가 → `'좌/우 반전'` → `Ctrl+Z` 복구 → `localStorage` 영속성 확인.
    - 가구 앞쪽 여유 공간(`+60cm`) 수정 및 `'여유 공간'` 체크박스 토글 확인.
    - 줌 확대 상태에서 `"PNG 내보내기"` 호출 시 `stage.position({ x: 0, y: 0 })` + `baseView`로 캡처한 뒤 원래 줌/팬 상태를 복원하는지 검증.
- **정적 검사 및 빌드 확인:**
  - `npm test`, `npm run lint`, `npm run build` 모두 통과.

---

## 7. 구현자에게 맡기는 사항

- `.zoom-controls`, `.clearance-presets`, `.furniture-doors`의 세부 여백·배경·그림자 스타일(기존 `--surface`, `--border`, `--accent`, `--accent-bg`, 44px 터치 영역 및 360px 무가로스크롤 준수).
- `PlanCanvas`의 줌/팬 제스처 DOM 테스트에서 Konva Stage / `getBoundingClientRect`를 모킹하거나 실제 jsdom 캔버스로 검증하는 구체적 방식.
- `TopBar`에서 `'여유 공간'` 체크박스의 정확한 배치 순서(`'눈금 자석'` 인접 배치 권장).
