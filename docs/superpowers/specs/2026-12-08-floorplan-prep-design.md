# 배치해봄 1단계: LH 도면 준비 설계

## 1. 목적과 배경

`배치해봄`의 주요 사용자는 LH 임대주택 입주자모집공고 PDF나 평면도 캡처 이미지 위에 가구를 미리 배치해 보려는 사람이다. 실제 공고문 PDF는 20~60페이지 분량으로 평면도가 1페이지에 없는 경우가 대부분이며, 한 페이지에 여러 평형이 나란히 배치되어 있거나 도면이 90° 누워 있는 경우가 흔하다.

현재 `배치해봄`은 상단 파일 선택 버튼으로만 업로드할 수 있고, PDF는 1페이지만 고정 변환하며, 업로드 즉시 긴 변 `2000px` JPEG로 축소해 캔버스에 올린다. 이 때문에 사용자는 외부 프로그램으로 페이지를 추출하고 자르거나 회전한 뒤에야 올릴 수 있다.

**핵심 목표:** 파일 선택·드래그앤드롭·클립보드 붙여넣기(`Ctrl+V`)로 올린 이미지와 PDF를 **원본 해상도에서 페이지 선택 → 90° 회전 → 사각 자르기**까지 한 번의 `"도면 준비"` 모달로 정리한 뒤, 최종 영역만 `2000px JPEG`로 변환해 치수선과 OCR 자동 축척 품질을 높인다.

---

## 2. 목표 · 비목표 · 안티목표

### 목표 (Goals)
- **3종 입력 경로:** 기존 `"평면도 올리기"` 버튼에 더해 앱 화면 전체 드래그앤드롭과 클립보드 이미지 붙여넣기(`Ctrl+V` / `⌘V`)를 지원한다.
- **다중 페이지 PDF 선택:** 2쪽 이상 PDF를 올리면 모달 안에서 8쪽 단위 배치 썸네일과 페이지 번호 직접 입력으로 평면도 페이지를 고른다. 1쪽 PDF는 페이지 선택 단계를 생략하고 바로 편집 단계로 진입한다.
- **원본 해상도 90° 회전 · 사각 자르기:** 선택한 PDF 페이지(고해상도 렌더) 또는 원본 이미지(`naturalWidth × naturalHeight`)를 기준으로 90° 좌/우 회전과 사각 자르기를 수행하고, `"이 도면 사용"` 시점에 단일 패스로 `MAX_SIDE_PX = 2000` 흰 배경 JPEG(0.85)로 변환해 기존 `setFloorplan` 흐름에 전달한다.
- **비파괴 취소와 자원 정리:** 준비 모달을 취소(`취소` 버튼 또는 `Esc`)하면 기존 평면도·축척·가구·편집 모드가 전혀 변경되지 않는다. PDF 문서(`PDFDocumentProxy`)와 임시 `ObjectURL`은 취소·확정·새 업로드·언마운트 시 누수 없이 정리한다.
- **모바일 360px & 접근성:** 360px 폭에서 가로 스크롤 없는 전체 화면 대응 모달, 44×44px 이상 터치 영역(자르기 핸들 포함), Pointer Events(`setPointerCapture`) 기반 마우스·터치 통합 드래그, `role="dialog"` · `aria-modal="true"`를 제공한다.

### 비목표 (Non-Goals)
- 자유 각도 회전(1° 단위 수평 맞추기), 원근 보정(키스톤), 이미지 보정(밝기·대비·흑백화).
- 이미 캔버스에 적용된 기존 평면도를 나중에 다시 자르거나 회전하는 재편집 기능.
- 다중 파일 일괄 업로드(여러 파일을 드롭하면 첫 번째 파일만 처리).
- 외부 크롭·모달 UI 라이브러리 추가.
- `Project` 저장 스키마(`version: 1`) 변경.

### 안티목표 (Anti-Goals)
- `2000px JPEG`로 먼저 축소한 이미지를 나중에 잘라내어 작은 평형 도면의 치수 숫자와 눈금이 뭉개지는 것.
- 수십 페이지짜리 LH 모집공고 PDF를 열 때 전 페이지를 한꺼번에 렌더링해 모바일 브라우저 메모리 초과(OOM)나 프리징이 나는 것.
- `<input>` / `<textarea>` / `<select>` / `contentEditable`에 포커스가 있을 때 `paste` 리스너가 텍스트·숫자 붙여넣기를 가로채거나 방해하는 것.
- 준비 모달이 열려 있는 동안 `App.tsx`의 전역 `keydown` 리스너(`R`, `Delete`, `Backspace`, `Escape`)가 뒤쪽 캔버스의 선택 가구를 회전·삭제하거나 `calibrate`/`measure` 모드를 건드리는 것.
- 파일 드래그 중 `dragover` 기본 동작을 막지 않아 브라우저가 이미지나 PDF를 새 탭으로 열어버리는 것.

---

## 3. 제약 조건

- **기존 프로젝트 제약 유지:** 서버·로그인·외부 API 없음(기존 OCR CDN 제외), 앱 이름 `배치해봄`, LH 로고 사용 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음, 상대 경로 배포(`base: './'`) 유지.
- **오프라인 PWA 호환:** 이미지/PDF 업로드·페이지 선택·회전·자르기 전 과정은 네트워크 없이 오프라인에서도 동작해야 한다(`pdf.worker.min-*.mjs`는 기존 Workbox 프리캐시 대상).
- **지연 로드 유지:** `pdfjs-dist`는 PDF 파일을 처리할 때만 동적 `import('./floorplan/pdfToImage')`로 불러온다(초기 번들에 포함하지 않는다).
- **의존성 제한:** 새 npm 패키지를 추가하지 않는다. 기존 React 19, `pdfjs-dist`, HTML5 Canvas, Pointer Events만 사용한다.
- **TypeScript / 린트 / 테스트 규칙:** `tsconfig.app.json`(`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`)과 `oxlint`(`react/rules-of-hooks`, `react/only-export-components`)를 준수한다. `src/` 아래에서 `node:*` import 금지, 타입 import는 `import type` 필수, `.tsx` 파일은 컴포넌트와 타입·상수만 export한다. DOM 테스트는 기존과 같이 `react-dom/client`의 `createRoot` + `react`의 `act`를 사용한다.
- **기존 API 호환:** `src/floorplan/loadImage.ts`의 `MAX_SIDE_PX`, `fitWithin`, `canvasToFloorplan`, `dataUrlToGray`, `imageFileToDataUrl` 및 `src/floorplan/pdfToImage.ts`의 `pdfFileToDataUrl` 시그니처와 기존 테스트 계약을 깨지 않는다.

---

## 4. 구현 방식 비교 및 선택

### 검토한 방식

1. **방식 A: 업로드 직후 원본 해상도 `"도면 준비"` 모달 — 채택**
   - 파일 선택·드래그앤드롭·붙여넣기 직후 준비 모달을 열고, 다중 PDF는 페이지 선택 → 편집(90° 회전 + 자르기)을 거쳐 `"이 도면 사용"` 시점에 원본 해상도에서 최종 2000px JPEG를 생성한다.
   - **트레이드오프:** 손댈 곳 없는 단일 이미지도 `"이 도면 사용"` 1클릭이 추가되지만, 취소 시 기존 평면도·축척·가구가 안전하게 보존되고, `PlanCanvas`의 기존 모드 및 3단계 줌/팬 설계와 완전히 분리된다.
2. **방식 B: 기존 `PlanCanvas`에 인라인 `'prepare'` 모드 추가 — 미채택**
   - `App.tsx`의 `Mode`에 `'prepare'`를 추가해 `PlanCanvas` 위에서 자르기·회전을 처리하는 방식.
   - **트레이드오프:** 다중 페이지 PDF 선택 UI 배치가 부자연스럽고, 취소 시 기존 평면도를 복원할 임시 버퍼가 필요하며, 3단계 줌/팬 도입 시 캔버스 좌표계와 얽혀 복잡도가 크게 커진다.
3. **방식 C: 단일 이미지는 즉시 적용 + 상단 `"도면 편집"`으로 후편집 (다중 PDF만 모달) — 미채택**
   - **트레이드오프:** 단일 이미지 업로드가 1클릭 빠르지만, 이미 2000px JPEG로 축소된 이미지를 나중에 자르면 치수 글자와 눈금이 흐려져 OCR·눈금 자석 정확도가 저하되고, 맞춘 축척과 가구 좌표가 무효화된다.

### 채택 이유
LH 공고문과 캡처 도면의 핵심 과제는 **원본 해상도를 유지한 채 원하는 평형만 정교하게 잘라내는 것**이다. 방식 A는 원본 해상도 보존, 다중 PDF 페이지 선택, 비파괴 취소, 그리고 향후 3단계 줌/팬과의 독립성을 가장 단순한 구조로 동시에 달성한다.

---

## 5. 상세 설계

### 5.1 입력 경로와 파일 판별 (`src/floorplan/fileInput.ts`)

지원 형식 판별과 클립보드·드롭 추출 로직을 순수 함수로 분리한다.

- **지원 형식 (`classifyFloorplanFile(file)`):**
  - `'image'`: `file.type`이 `'image/png' | 'image/jpeg' | 'image/webp'` 중 하나.
  - `'pdf'`: `file.type === 'application/pdf'` 또는 파일명이 `.pdf`(대소문자 무시)로 끝남.
  - `'unsupported'`: 그 외 모든 파일 → 오류 문구 `'지원하지 않는 파일 형식입니다.'`.
- **클립보드 붙여넣기 (`window` `paste` 이벤트):**
  - 준비 모달이 열려 있으면 무시한다.
  - `event.target`이 `INPUT`, `TEXTAREA`, `SELECT`이거나 `isContentEditable === true`이면 무시해 일반 텍스트·숫자 붙여넣기를 방해하지 않는다.
  - `extractClipboardFile(clipboardData)`: `clipboardData.items`에서 `kind === 'file'`인 항목의 `getAsFile()`을 우선 수집하고, 없으면 `clipboardData.files`를 확인한다. 지원 형식 파일이 있으면 첫 번째 지원 파일을 선택한다. 지원 형식은 없고 다른 파일만 있으면 `'지원하지 않는 파일 형식입니다.'`를 표시한다. 파일 자체가 없고 텍스트만 있으면 아무 동작도 하지 않는다.
  - 파일을 감지했을 때만 `event.preventDefault()`를 호출하고 파일 준비 흐름으로 넘긴다.
- **드래그앤드롭 (`.app` 컨테이너):**
  - `hasDraggedFiles(dataTransfer)`: `dataTransfer.types`에 `'Files'`가 포함되어 있을 때만 반응한다(텍스트 선택 드래그 등은 무시).
  - `dragenter`/`dragleave` 중첩 카운터로 자식 요소 경계 깜빡임을 방지한다.
  - 준비 모달이 닫혀 있고 파일 드래그 중일 때 앱 전체 위에 반투명 드롭 오버레이(`.drop-overlay`, 문구: `'평면도 이미지 또는 PDF를 놓아 주세요'`)를 표시한다.
  - 준비 모달이 열려 있을 때는 드롭 오버레이를 표시하지 않고 파일을 교체하지 않지만, `dragover`와 `drop`에서 `event.preventDefault()`를 호출해 브라우저가 파일을 새 탭으로 여는 사고를 막는다.
  - 드롭 시 `dataTransfer.files[0]`을 파일 준비 흐름으로 전달한다(다중 파일은 첫 번째만 처리).
- **빈 캔버스 안내 문구 (`PlanCanvas.tsx`):**
  - 기존 `'평면도 이미지나 PDF를 올려 주세요.'`를 `'평면도 이미지나 PDF를 올리거나 끌어다 놓으세요. (붙여넣기 가능)'`으로 안내한다.

### 5.2 원본 해상도 로딩과 PDF 세션 (`src/floorplan/loadImage.ts`, `src/floorplan/pdfToImage.ts`)

#### 이미지 원본 로드 (`loadImageFile(file)`)
- 지원 형식 외 파일은 `'지원하지 않는 파일 형식입니다.'` 예외.
- `URL.createObjectURL(file)`로 `HTMLImageElement`를 `decode()`한 뒤 `{ source: HTMLImageElement, widthPx: img.naturalWidth, heightPx: img.naturalHeight, cleanup: () => void }`를 반환한다.
- `decode()` 실패 시 `ObjectURL`을 즉시 해제하고 `'이미지를 열 수 없습니다.'` 예외를 던진다.
- `cleanup()`은 멱등(`URL.revokeObjectURL`을 한 번만 호출)하게 구현해 모달 종료 시 메모리를 회수한다.

#### PDF 세션 (`openPdfSession(file)`)
- PDF 형식이 아니면 `'지원하지 않는 파일 형식입니다.'` 예외.
- `pdfjs-dist`로 문서를 열어 다음 인터페이스의 `PdfSession`을 반환한다(암호·손상·0페이지 등 실패 시 `loadingTask.destroy()` 후 `'PDF를 열 수 없습니다. 암호가 걸렸거나 손상된 파일일 수 있습니다.'` 예외):
  - `pageCount: number`
  - `renderThumbnail(pageNumber: number, maxSidePx?: number): Promise<{ dataUrl: string; widthPx: number; heightPx: number }>` — 기본 `maxSidePx = 240`, 흰 배경 + JPEG(0.75) 썸네일 dataURL 반환.
  - `renderPage(pageNumber: number): Promise<{ canvas: HTMLCanvasElement; widthPx: number; heightPx: number }>` — 편집용 고해상도 캔버스 반환.
  - `destroy(): Promise<void>` — 멱등하게 `loadingTask.destroy()` 수행.
- **고해상도 페이지 렌더링 스케일 (`computePdfRenderScale(baseW, baseH)`):**
  - `baseViewport = page.getViewport({ scale: 1 })`에서 긴 변 `longest = Math.max(baseW, baseH)`, 면적 `area = baseW * baseH`를 구한다.
  - 목표 긴 변 `PDF_TARGET_LONG_SIDE_PX = 3000`, 최대 긴 변 `PDF_MAX_SIDE_PX = 4096`, 최대 캔버스 면적 `PDF_MAX_AREA_PX = 16_000_000`(iOS Safari 단일 캔버스 한도 16.7MP 안전 마진), 최대 배율 `PDF_MAX_SCALE = 3`, 최소 목표 배율 `PDF_MIN_SCALE = 2`를 사용해:
    - `desired = Math.min(PDF_MAX_SCALE, Math.max(PDF_MIN_SCALE, PDF_TARGET_LONG_SIDE_PX / longest))`
    - `safeCap = Math.min(PDF_MAX_SIDE_PX / longest, Math.sqrt(PDF_MAX_AREA_PX / area))`
    - `scale = Math.min(desired, safeCap)`
  - 흰 배경(`#ffffff`)을 먼저 칠한 뒤 `page.render({ canvas, viewport })`를 수행한다.
- 기존 `pdfFileToDataUrl(file)`은 내부에서 `openPdfSession(file)` → `renderPage(1)` → `canvasToFloorplan(...)` → `finally { await session.destroy() }`로 구현해 하위 호환을 유지한다.

### 5.3 회전 · 자르기 순수 수학 및 단일 패스 변환 (`src/floorplan/cropTransform.ts`)

모든 좌표·회전·클램핑·출력 크기 계산을 DOM 없이 테스트 가능한 순수 함수로 작성한다.

- **타입:**
  - `QuarterRotation = 0 | 90 | 180 | 270` (기존 `Rotation`과 동일 값 집합)
  - `NormalizedRect = { x: number; y: number; w: number; h: number }` (현재 회전된 화면 기준 `[0, 1]` 비율)
  - `CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e'`
- **상수:**
  - `FULL_CROP: NormalizedRect = { x: 0, y: 0, w: 1, h: 1 }`
  - `MIN_CROP_RATIO = 0.05` (가로·세로 각 최소 5%)
- **순수 함수:**
  - `rotateQuarter(current: QuarterRotation, delta: -90 | 90): QuarterRotation`
  - `rotatedDimensions(srcW: number, srcH: number, rotation: QuarterRotation): { w: number; h: number }` — `90 | 270`이면 `{ w: srcH, h: srcW }`, 아니면 `{ w: srcW, h: srcH }`.
  - `rotateCropRect(rect: NormalizedRect, delta: -90 | 90): NormalizedRect`:
    - `+90`(시계): `{ x: 1 - (rect.y + rect.h), y: rect.x, w: rect.h, h: rect.w }`
    - `-90`(반시계): `{ x: rect.y, y: 1 - (rect.x + rect.w), w: rect.h, h: rect.w }`
    - 부동소수점 오차 방지를 위해 `[0, 1]` 범위로 클램프한다. 전체 선택(`FULL_CROP`)은 회전 후에도 `FULL_CROP`이다.
  - `resizeCropRect(start: NormalizedRect, handle: CropHandle, dx: number, dy: number): NormalizedRect`:
    - `handle === 'move'`: `w`, `h`를 유지한 채 `x`를 `[0, 1 - w]`, `y`를 `[0, 1 - h]`로 클램프.
    - 8방향 핸들(`nw`, `ne`, `sw`, `se`, `n`, `s`, `w`, `e`): 반대편 경계를 고정하고 최소 크기 `MIN_CROP_RATIO`와 `[0, 1]` 경계 안으로 클램프한다(반대편으로 뒤집히지 않는다).
  - `computeCropPixelRect(rotatedW: number, rotatedH: number, crop: NormalizedRect): { sx: number; sy: number; sw: number; sh: number }`:
    - `sx = Math.max(0, Math.min(rotatedW - 1, Math.round(crop.x * rotatedW)))`
    - `sy = Math.max(0, Math.min(rotatedH - 1, Math.round(crop.y * rotatedH)))`
    - `sw = Math.max(1, Math.min(rotatedW - sx, Math.round(crop.w * rotatedW)))`
    - `sh = Math.max(1, Math.min(rotatedH - sy, Math.round(crop.h * rotatedH)))`
  - `isFullCrop(crop: NormalizedRect): boolean`: `x <= 1e-4 && y <= 1e-4 && w >= 1 - 1e-4 && h >= 1 - 1e-4`.
- **단일 패스 최종 변환 (`exportPreparedFloorplan(source, srcW, srcH, rotation, crop)`):**
  1. `rotatedDimensions(srcW, srcH, rotation)` → `(rotW, rotH)`.
  2. `computeCropPixelRect(rotW, rotH, crop)` → `(sx, sy, sw, sh)`.
  3. `fitWithin(sw, sh, MAX_SIDE_PX)` → `(outW, outH)` (최대 2000px).
  4. `outW × outH` 크기의 출력 캔버스 **1장**만 생성, `#ffffff` 배경 채움.
  5. 변환 행렬 적용 후 원본 1회 `drawImage`:
     - `ctx.scale(outW / sw, outH / sh)`
     - `ctx.translate(-sx, -sy)`
     - 회전에 따른 원점 이동 + `ctx.rotate(rotation * Math.PI / 180)`:
       - `0`: 이동 없음
       - `90`: `ctx.translate(srcH, 0)` 후 `rotate(90°)`
       - `180`: `ctx.translate(srcW, srcH)` 후 `rotate(180°)`
       - `270`: `ctx.translate(0, srcW)` 후 `rotate(270°)`
     - `ctx.drawImage(source, 0, 0, srcW, srcH)`
  6. `canvas.toDataURL('image/jpeg', 0.85)`와 `{ dataUrl, widthPx: outW, heightPx: outH }` 반환.

### 5.4 도면 준비 모달 UX (`src/components/FloorplanPrepModal.tsx`)

모달은 `role="dialog"`, `aria-modal="true"`, `aria-labelledby`를 갖춘 오버레이로 렌더링된다.

#### 단계 전환 상태 머신
- **이미지 업로드:** 로드 완료 즉시 `step = 'crop'`으로 모달 오픈.
- **1쪽 PDF 업로드:** `openPdfSession` 후 즉시 1쪽 고해상도 렌더 → `step = 'crop'`으로 모달 오픈.
- **2쪽 이상 PDF 업로드:** `openPdfSession` 완료 즉시 `step = 'select-page'`으로 모달 오픈.
  - 페이지 카드 선택 → 로딩 표시(중복 선택 방지) → `renderPage(pageNumber)` 완료 시 `step = 'crop'`으로 전환.
  - `step = 'crop'`에서 `"다른 페이지 선택"` 클릭 시 다시 `step = 'select-page'`로 복귀(`rotation = 0`, `crop = FULL_CROP` 초기화).
- **레이스 방어:** 모달 오픈·페이지 전환·썸네일 배치 렌더·최종 적용은 모두 시퀀스 번호(또는 취소 플래그)로 보호해, 도중에 취소하거나 다른 배치를 넘겼을 때 이전 비동기 결과가 상태를 덮어쓰지 않도록 한다.

#### 단계 1: PDF 페이지 선택 (`PdfPagePicker`)
- 한 배치당 최대 **8쪽**(`PAGES_PER_BATCH = 8`) 표시(예: `1–8 / 32쪽`).
- 상단 컨트롤:
  - `이전` / `다음` 배치 버튼(첫/마지막 배치에서 비활성)
  - 페이지 범위 표시(`1–8 / 32쪽`)
  - 페이지 번호 직접 입력(`<input type="number" min={1} max={pageCount}>` + `이동` 버튼): 유효 범위 밖 값은 `1..pageCount`로 보정하거나 오류 안내, 유효한 번호 입력 후 `이동`(또는 Enter)을 누르면 해당 페이지가 속한 배치로 이동하고 그 페이지 카드를 강조(또는 바로 열기 — **결정:** 해당 페이지가 속한 배치로 이동해 눈으로 확인 후 탭하거나, 옆 버튼 `바로 열기` 대신 **해당 페이지를 바로 선택해 편집 단계로 진입**하게 하면 40쪽 공고문에서 "17쪽이 평면도"임을 아는 사용자가 1번에 바로 진입할 수 있어 훨씬 빠르다!).
    - 정리: 썸네일 탐색은 `이전`/`다음` 배치 버튼, 번호 입력(`페이지 번호` + `열기`)은 해당 페이지를 즉시 고해상도 렌더해 편집 단계로 진입!
- 썸네일 그리드:
  - 데스크톱 4열, 태블릿 3열, 모바일(360px) 2열.
  - 각 카드는 `button` 요소로 페이지 번호(`1쪽`, `2쪽`...)와 썸네일 이미지를 표시한다. 렌더 대기 중에는 고정 비율 플레이스홀더를 보여 레이아웃 흔들림을 막는다.
  - 배치 내 썸네일은 메모리 피크를 줄이기 위해 순차 렌더링하며, 이미 렌더링된 페이지 썸네일은 모달 세션 메모리 캐시(`Map<number, string>`)에 보관해 이전/다음 이동 시 재렌더링하지 않는다(모달 종료 시 GC).
- 하단/상단 닫기: `취소` 버튼.

#### 단계 2: 회전 · 자르기 편집 (`CropEditor`)
- **미리보기 렌더링:**
  - 원본 소스와 `rotation`이 바뀔 때마다 화면 표시용 `<canvas>`(긴 변 최대 `1200px`, 회전 반영)에 1회 그려 `<img>` 또는 `<canvas>`로 표시한다.
  - 표시 박스는 회전된 이미지의 실제 종횡비 그대로 컨테이너 안에 맞추고(`object-fit` 여백 없이 정확히 이미지 경계와 일치하는 래퍼 `.crop-stage`), 그 위에 `position: absolute; inset: 0` 자르기 오버레이를 얹어 포인터 좌표를 `(clientX - rect.left) / rect.width`로 정확히 `[0, 1]` 정규화한다.
- **자르기 오버레이 & 핸들:**
  - 선택 영역 바깥 4방향(상·하·좌·우) 어두운 반투명 마스크(`rgba(15, 23, 42, 0.55)`).
  - 선택 영역 테두리(`2px solid #7c3aed`) + 3×3 얇은 가이드선.
  - 4개 모서리(`nw`, `ne`, `sw`, `se`) + 4개 변 중앙(`n`, `s`, `w`, `e`) 핸들: 시각적 표시 크기와 별개로 포인터 히트 영역을 최소 **44×44px**로 확보한다.
  - 선택 영역 내부를 드래그하면 `handle = 'move'`로 박스를 이동한다.
  - 모든 핸들과 이동 영역은 `touch-action: none`과 `setPointerCapture(event.pointerId)`를 사용해 모바일 스크롤과 충돌 없이 드래그한다.
- **액션 바 (44px 이상 터치 영역):**
  - `↺ 왼쪽 90°`, `↻ 오른쪽 90°`, `영역 초기화`(`isFullCrop(crop)`이면 비활성)
  - (다중 페이지 PDF일 때만) `다른 페이지`
  - 출력 예상 해상도 표시(예: `출력 1640 × 1120px`, `computeCropPixelRect` + `fitWithin` 기준)
  - `취소`, `이 도면 사용` (Primary 버튼)
- **키보드 동작:**
  - `Esc`: 모달 닫기(취소).
  - `Enter`: `<input>`이나 다른 버튼에 포커스가 있지 않은 편집 단계에서 `"이 도면 사용"` 실행(PDF 페이지 선택의 번호 입력폼에서는 해당 폼 submit만 동작).

### 5.5 `App.tsx` 통합과 전역 단축키 충돌 방지

- `App.tsx`는 준비 세션 상태(`prepSession`)를 관리한다:
  - `null` (모달 닫힘)
  - `{ kind: 'image', image: LoadedImage }`
  - `{ kind: 'pdf', session: PdfSession, selectedPage: RenderedPage | null }` (1쪽 PDF는 `selectedPage`를 채운 상태로 모달 오픈)
- 파일 입력 진입점(`handleFile`)을 파일 선택 버튼, 드래그앤드롭, 클립보드 붙여넣기 모두 하나의 함수로 통합한다.
  - `handleFile` 시작 시 로딩 문구(`'불러오는 중…'`)를 표시하되, 기존 평면도·모드·가구는 아직 건드리지 않는다.
  - 원본 로드 성공 시 기존 `prepSession`이 있으면 정리하고 새 `prepSession`을 열어 로딩 문구를 비운다.
  - 실패 시 기존 오류 문구를 표시하고 기존 평면도를 그대로 유지한다.
- `"이 도면 사용"` 확정 콜백(`handleApplyPrepared`):
  - `invalidateAutoScale()` 호출
  - `dispatch({ type: 'setFloorplan', imageDataUrl: result.dataUrl, widthPx: result.widthPx, heightPx: result.heightPx })`
  - `setMode('edit')`, `setSegment(EMPTY_SEGMENT)`, `setLengthValue('')`, `setStatus('')`
  - `prepSession` 자원 정리 후 닫기.
- **전역 단축키 격리 (`App.tsx` `keydown`):**
  - `prepSession !== null`이면 `App.tsx`의 기존 전역 `Escape`/`R`/`Delete`/`Backspace` 핸들러를 즉시 `return`하여 뒤쪽 캔버스 조작이 절대 일어나지 않게 한다(`Esc` 닫기는 모달 자체가 처리).
- **컴포넌트 언마운트 정리:**
  - `App` 언마운트 시 열려 있는 `prepSession`의 `cleanup()` / `session.destroy()`를 호출한다.

---

## 6. 검증 전략

- **순수 함수 단위 테스트 (Vitest):**
  - `src/floorplan/fileInput.test.ts`: 이미지/PDF/미지원 확장자·MIME 분류, 클립보드 `items`/`files` 추출(텍스트만 있을 때 `null`, 미지원 파일만 있을 때 구분), 드래그 `'Files'` 판별.
  - `src/floorplan/cropTransform.test.ts`: 90° 좌/우 회전 크기 계산, 회전 시 자르기 영역 동반 회전(4회 회전 시 원복, `FULL_CROP` 불변), 8방향 핸들 리사이즈 및 `move` 경계 클램핑·`MIN_CROP_RATIO` 최소 크기 유지(반대편 뒤집힘 방지), `computeCropPixelRect` 반올림·최소 `1px` 보장.
  - `src/floorplan/pdfToImage.test.ts`: 미지원 형식 거부, `computePdfRenderScale`의 A4(3배)·초대형 도면(4096px 및 16MP 면적 상한) 계산 검증, `openPdfSession` 모킹 테스트(1쪽/다중쪽, `destroy` 멱등성, 손상/암호 PDF 오류 처리).
- **컴포넌트 · 통합 테스트 (Vitest + jsdom, `createRoot` + `act`):**
  - `src/components/FloorplanPrepModal.test.tsx`:
    - 다중 PDF(예: 12쪽)에서 1배치(1~8쪽)만 썸네일 렌더 → `다음` 클릭 시 9~12쪽 렌더 → 페이지 번호 직접 입력(`10`)으로 바로 편집 단계 진입 → `다른 페이지`로 복귀.
    - 편집 단계에서 좌/우 90° 회전, `영역 초기화` 활성/비활성, `취소` 및 `Esc` 닫기, `이 도면 사용` 시 최종 변환 결과 전달.
  - `src/App.prep.test.tsx`:
    - 이미지 파일 업로드 시 준비 모달이 열리고, `취소`하면 기존 평면도·가구·축척이 유지된다.
    - `이 도면 사용` 클릭 시 `setFloorplan`이 반영되고 모달이 닫히며 리소스 `cleanup()`이 호출된다.
    - `Ctrl+V` 클립보드 이미지 붙여넣기 시 모달이 열리고, `<input>` 포커스 중 붙여넣기·텍스트만 붙여넣기는 무시된다.
    - 드래그앤드롭 시 드롭 오버레이 표시 및 첫 번째 파일로 모달 진입.
    - 모달이 열려 있을 때 `R` / `Delete` / `Backspace` 키가 선택된 가구를 회전·삭제하지 않는다.
- **정적 검사 및 빌드 확인:**
  - `npm test`, `npm run lint`, `npm run build` 모두 통과.
  - 모바일 360px 뷰포트에서 모달·썸네일 그리드·자르기 핸들 가로 스크롤 없음 및 오프라인 PDF 동작 수동 점검.

---

## 7. 구현자에게 맡기는 사항

- 모달(`.prep-modal`), 드롭 오버레이(`.drop-overlay`), 썸네일 그리드, 자르기 핸들의 세부 여백·그림자·애니메이션 스타일(기존 `src/index.css`의 `--surface`, `--border`, `--accent`, `--accent-bg`, 44px 터치 영역 및 `env(safe-area-inset-*)` 규칙을 따름).
- `FloorplanPrepModal.tsx` 내부를 단일 파일로 둘지 `PdfPagePicker.tsx` / `CropEditor.tsx` 서브 컴포넌트로 분리할지 여부(`oxlint` `react/only-export-components` 준수).
- jsdom 환경에서 `<canvas>` 2D 컨텍스트·`toDataURL`·`PointerEvent`가 제한적이므로 테스트에서 캔버스 변환 계층을 주입하거나 모킹하는 구체적 방식.
