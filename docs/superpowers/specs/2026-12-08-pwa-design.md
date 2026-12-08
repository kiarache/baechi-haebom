# 배치해봄 PWA 적용 설계

## 1. 목적과 배경

`배치해봄`은 서버 없이 브라우저 안에서 동작하는 정적 가구 배치 웹앱이다. 현재는 매번 브라우저 주소창이나 북마크로 열어야 하고, 모바일 브라우저 주소창·하단 툴바·당겨서 새로고침 제스처가 캔버스 조작과 겹쳐 앱처럼 편하게 쓰기 어렵다.

**핵심 목표:** 사용자가 스마트폰과 데스크톱의 홈 화면에 `배치해봄`을 설치해, 일반 앱처럼 바로 열고 쾌적하게 평면도 가구 배치를 할 수 있는 PWA 경험을 제공한다.

---

## 2. 목표 · 비목표 · 안티목표

### 목표 (Goals)
- **설치 가능(Installable):** Android Chrome/Edge, 데스크톱 Chrome/Edge, iOS Safari에서 홈 화면에 설치할 수 있다.
- **Standalone 앱 사용감:** 주소창 없는 독립 창(`display: standalone`), 전용 아이콘(일반/maskable/Apple Touch), 상태바 테마색(`#7c3aed`), 노치/홈 바 안전영역(`viewport-fit=cover`), 당겨서 새로고침 억제(`overscroll-behavior`).
- **즉시 실행과 기본 오프라인 동작:** 앱 본체와 PDF 워커(`pdf.worker.min-*.mjs`)를 프리캐시해 재방문 시 바로 열리고, 오프라인에서도 이미지/PDF 업로드·축척 맞추기·가구 배치·저장·PNG 내보내기가 동작한다.
- **가벼운 설치 진입점:** 브라우저로 열었을 때만 노출(설치된 앱으로 열면 숨김). Android/데스크톱은 설치 가능 시 상단 바 `"앱 설치"` 버튼, iOS Safari는 닫을 수 있는 한 줄 설치 안내 배너 제공.
- **안전한 수동 업데이트:** 새 배포가 준비되면 작업 중인 상태를 강제로 끊지 않고 배너로 알려 사용자가 `"새로고침"`을 눌러 반영한다.
- **명확한 오프라인 OCR 안내:** 오프라인에서 `"자동 축척"`을 누르면 일반 실패 문구 대신 오프라인 안내 문구를 보여 준다.

### 비목표 (Non-Goals)
- 자동 축척 OCR(`tesseract.js` WASM 약 2.9MB + `eng.traineddata` 약 5.2MB, 외부 CDN)의 프리캐시·런타임 캐시·저장소 내장.
- 푸시 알림, 백그라운드 동기화, 서버/계정 연동.
- OS 파일 연결(`file_handlers`) 및 공유 타깃(`share_target`).
- 클라이언트 라우터 추가 또는 기존 배치·축척·측정·내보내기 기능 변경.

### 안티목표 (Anti-Goals)
- 이미 홈 화면 앱(`standalone`)으로 실행 중인데 설치 버튼이나 iOS 설치 안내가 다시 표시되는 것.
- 축척 맞추기·치수 재기 도중에 서비스 워커가 페이지를 강제 새로고침해 작업 중인 선을 초기화하는 것.
- GitHub Pages 하위 경로(`/baechi-haebom/`) 배포에서 매니페스트·아이콘·서비스 워커가 루트(`/`)를 참조해 404가 나는 것.
- 모바일 폭 360px에서 설치·업데이트 UI 때문에 가로 스크롤이 생기거나 캔버스를 과도하게 가리는 것.

---

## 3. 제약 조건

- **기존 프로젝트 제약 유지:** 서버·로그인·외부 API 없음(기존 OCR CDN 제외). 앱 이름은 `배치해봄`, LH 로고 사용 금지, 하단 고지 문구(`LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.`) 유지, 모바일 360px 가로 스크롤 없음.
- **상대 경로 배포 유지:** `vite.config.ts`의 `base: './'`를 유지한다. `배치해봄`은 하위 라우트가 없는 단일 URL 앱이므로, 매니페스트(`start_url`, `scope`, `id`, 아이콘 `src`)·서비스 워커 범위·`index.html` 아이콘 링크를 모두 상대 경로(`./` 또는 선행 `/` 없음)로 통일해 로컬 `vite preview`, GitHub Pages(`/baechi-haebom/`), 추후 커스텀 도메인(`/`) 어디서나 동일하게 동작하게 한다.
- **기술 스택 및 정적 검사:** Vite `^8.4.0`, React `^19.3.1`, TypeScript `~7.0.2`(`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`), `oxlint`(`react/rules-of-hooks`, `react/only-export-components`), Vitest + jsdom. `npm test`, `npm run lint`, `npm run build`가 모두 통과해야 한다.
- **의존성:** `vite-plugin-pwa` v2 이상을 `devDependencies`로 추가한다(Vite 8 peer dependency 지원). 빌드 파이프라인에 무거운 이미지 변환 런타임은 추가하지 않는다.
- **저장소 키 규칙:** 기존 `baechi-haebom:project:v1`과 같은 네임스페이스로 iOS 설치 안내 닫기 상태를 `baechi-haebom:ios-install-dismissed:v1`에 저장한다. 사생활 보호 모드 등으로 `localStorage` 접근이 실패해도 앱이 죽지 않고 메모리 상태로만 동작한다.

---

## 4. 구현 방식 비교 및 선택

### 검토한 방식
1. **방식 A: `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'prompt'`) — 채택**
   - Vite 8을 지원하는 `vite-plugin-pwa` v2로 빌드 시 `manifest.webmanifest`와 Workbox 기반 `sw.js`를 자동 생성한다.
   - `dist/`의 JS·CSS·HTML과 `pdf.worker.min-*.mjs`(약 1.24MB)를 해시 기반으로 자동 프리캐시·구버전 정리하고, `virtual:pwa-register/react`로 `needRefresh` 상태를 받아 수동 업데이트 배너와 연결한다.
   - **트레이드오프:** 개발 의존성이 추가되고 Vitest 단위 테스트를 위해 가상 모듈을 감싼 얇은 어댑터가 필요하지만, GitHub Pages 재배포 시 구버전 HTML과 새 청크가 섞이지 않도록 보장하는 Workbox 수명주기 관리가 검증되어 있다.
2. **방식 B: 의존성 없는 자체 `sw.js` + Vite 빌드 플러그인 — 미채택**
   - `public/manifest.webmanifest`와 `public/sw.js`를 직접 작성하고 Vite 빌드 훅으로 `dist/` 파일 목록을 주입하는 방식.
   - **트레이드오프:** 외부 의존성은 없지만, 설치 중 부분 실패 복구·`waiting`→`active` 경합·iOS Safari standalone 캐시 갱신 등 모바일 SW 엣지 케이스를 직접 책임져야 한다.

*(런타임 캐시만 거는 단순 `sw.js`는 Vite 해시 번들과 PDF 워커를 설치 시점에 프리캐시하지 못하고 구버전 캐시가 쌓이므로 검토 단계에서 제외했다.)*

### 채택 이유
정적 GitHub Pages 배포에서 가장 위험한 장애는 배포 직후 구버전 HTML과 새 해시 청크가 어긋나는 것이다. `vite-plugin-pwa`의 Workbox 프리캐시와 자동 캐시 정리(`cleanupOutdatedCaches`)로 이 위험을 제거하고, `registerType: 'prompt'`로 작업 중 강제 새로고침을 막는다.

---

## 5. 상세 설계

### 5.1 Web App Manifest와 아이콘

`vite-plugin-pwa`가 `dist/manifest.webmanifest`를 생성하며, 필드 값은 다음과 같이 고정한다.

- `name`: `"배치해봄"`
- `short_name`: `"배치해봄"`
- `description`: `"평면도 위에 실제 cm 크기의 가구를 배치해 보는 시뮬레이터"`
- `lang`: `"ko"`
- `display`: `"standalone"`
- `start_url`: `"./"`
- `scope`: `"./"`
- `id`: `"./"`
- `theme_color`: `"#7c3aed"` (기존 `--accent`)
- `background_color`: `"#eef0f3"` (기존 `--bg`)
- `icons`:
  - `icons/icon-192.png` (`192x192`, `image/png`, `purpose: "any"`)
  - `icons/icon-512.png` (`512x512`, `image/png`, `purpose: "any"`)
  - `icons/icon-maskable-512.png` (`512x512`, `image/png`, `purpose: "maskable"`)

아이콘 파일은 기존 `public/favicon.svg`(`#7c3aed` 보라 배경 + 흰 집 아이콘)를 기준으로 다음 4개 정적 PNG를 생성해 `public/icons/`에 커밋한다.
- `public/icons/icon-192.png`, `public/icons/icon-512.png`: `favicon.svg` 비율 그대로 렌더링.
- `public/icons/icon-maskable-512.png`: 전체를 `#7c3aed` 불투명 배경으로 채우고 집 아이콘을 중앙 안전 영역(지름 80% 이내)에 배치해 안드로이드 원형/스퀘클 마스킹 시 잘리지 않게 한다.
- `public/icons/apple-touch-icon-180.png`: `180x180`, 둥근 모서리 투명 영역 없이 전체 `#7c3aed` 불투명 배경 위에 집 아이콘 배치(iOS가 자동 라운딩하며, 투명 영역이 있으면 검정으로 채워짐).

### 5.2 HTML 메타태그 및 Standalone UI 보강

- `index.html`:
  - `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`
  - `<meta name="theme-color" content="#7c3aed" />`
  - `<meta name="mobile-web-app-capable" content="yes" />`
  - `<meta name="apple-mobile-web-app-capable" content="yes" />`
  - `<meta name="apple-mobile-web-app-status-bar-style" content="default" />`
  - `<meta name="apple-mobile-web-app-title" content="배치해봄" />`
  - `<link rel="apple-touch-icon" href="./icons/apple-touch-icon-180.png" />`
  - (`manifest` 링크는 `vite-plugin-pwa`가 상대 경로 `./manifest.webmanifest`로 자동 주입한다.)
- `src/index.css` · `src/App.css`:
  - `html, body`에 `overscroll-behavior-y: none`을 적용해 standalone 모드에서 당겨서 새로고침·화면 바운스를 막는다.
  - `.top-bar`의 상단/좌우 패딩에 `env(safe-area-inset-top)`, `env(safe-area-inset-left)`, `env(safe-area-inset-right)`를 반영한다(하단 안전영역은 기존 `.app-footer`·`.furniture-panel`에 이미 반영되어 있으며 `viewport-fit=cover` 추가로 실제 동작한다).

### 5.3 서비스 워커와 캐싱 정책

`vite.config.ts`의 `VitePWA` 설정:
- `registerType: 'prompt'`
- `scope: './'`
- `includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png']`
- `workbox`:
  - `globPatterns: ['**/*.{js,mjs,css,html,svg,png,webmanifest}']` (`.mjs`를 포함해 `pdf.worker.min-*.mjs` 프리캐시 보장)
  - `maximumFileSizeToCacheInBytes: 3 * 1024 * 1024` (현재 `pdf.worker.min` 1.24MB, 소폭 증가 여유 확보)
  - `navigateFallback: 'index.html'`
  - `cleanupOutdatedCaches: true`
- `devOptions: { enabled: false }` (개발 서버 HMR 간섭 방지)

외부 CDN 요청(`tesseract.js` WASM·언어 데이터)은 캐시 대상에 넣지 않는다.

### 5.4 오프라인 OCR 안내

`App.tsx`의 `handleAutoScale`에서:
- 실행 시작 시 `navigator.onLine === false`이면 OCR 워커를 호출하지 않고 즉시 `status`를 다음 문구로 설정하고 종료한다:
  `오프라인 상태에서는 자동 축척을 사용할 수 없습니다. 두 점을 직접 찍어 주세요.`
- 실행 도중 예외가 발생했을 때도 `navigator.onLine === false`이면 동일한 오프라인 문구를 표시한다(온라인 상태의 일반 실패는 기존 `AUTO_SCALE_FAILED` 유지).

### 5.5 설치 진입점과 업데이트 배너 UX

**Standalone 판별:**
- `window.matchMedia('(display-mode: standalone)').matches` 또는 iOS 레거시 `navigator.standalone === true`이면 설치된 앱으로 간주한다.

**1) Android / 데스크톱 `"앱 설치"` 버튼 (`TopBar`):**
- `window`의 `beforeinstallprompt` 이벤트를 구독해 `event.preventDefault()` 후 보관한다.
- standalone이 아니고 보관된 프롬프트가 있을 때만 `TopBar`에 `"앱 설치"` 버튼을 표시한다(기존 버튼과 동일한 44px 터치 영역 스타일).
- 버튼 클릭 시 `prompt()`를 실행하고 `userChoice`가 끝나면 보관된 프롬프트를 비운다(브라우저 규격상 1회용).
- 수락(`accepted`)하거나 `appinstalled` 이벤트가 발생하면 버튼을 숨기고 `TopBar` 상태 문구에 `앱을 설치했습니다.`를 표시한다.

**2) iOS Safari 한 줄 설치 안내 배너 (`.pwa-banner`):**
- 노출 조건(모두 충족 시):
  1. standalone이 아님
  2. iOS Safari임: UA가 `iPhone|iPad|iPod`이거나(`Macintosh`이면서 `navigator.maxTouchPoints > 1`인 iPadOS), 그리고 `Safari`를 포함하면서 타사 iOS 브라우저 토큰(`CriOS|FxiOS|EdgiOS|OPiOS`)을 포함하지 않음
  3. `beforeinstallprompt`가 캡처되지 않음
  4. `localStorage` 키 `baechi-haebom:ios-install-dismissed:v1`가 `'1'`이 아님
- 위치와 구성: `TopBar` 바로 아래 얇은 한 줄 바(`.pwa-banner`).
  - 문구: `홈 화면에 추가해 앱처럼 쓸 수 있어요: Safari 공유 버튼 → "홈 화면에 추가"`
  - `"닫기"` 버튼: 클릭 시 `localStorage`에 `'1'`을 저장하고 배너를 숨긴다(`localStorage` 쓰기 실패 시에도 현재 세션에서는 숨김).

**3) 새 버전 업데이트 배너 (`.pwa-banner`):**
- `virtual:pwa-register/react`의 `useRegisterSW`를 감싼 얇은 훅으로 `needRefresh`, `applyUpdate`, `dismissUpdate`를 제공한다.
- `needRefresh === true`일 때 `TopBar` 바로 아래에 표시(`role="status"`):
  - 문구: `새 버전이 준비되었습니다.`
  - `"새로고침"` 버튼(`updateServiceWorker(true)` 호출)
  - `"나중에"` 버튼(현재 세션에서 배너만 숨김)
- **배너 우선순위:** 업데이트 배너와 iOS 설치 안내 배너가 동시에 조건을 만족하면 **업데이트 배너만 표시**해 캔버스 세로 공간을 확보한다.

### 5.6 검증 전략

- **단위 테스트 (Vitest + jsdom):**
  - standalone 감지(표준 `matchMedia` 및 iOS `navigator.standalone`)
  - iOS Safari 판별(iPhone Safari, iPadOS Safari, iOS Chrome/Firefox/Edge 제외, Android Chrome/데스크톱 Safari 제외)
  - iOS 설치 안내 닫기 상태 저장·복원 및 `localStorage` 예외 방어
  - `beforeinstallprompt` → `"앱 설치"` 클릭(`accepted` / `dismissed`) → `appinstalled` 상태 전이
  - 오프라인 OCR 가드(`navigator.onLine === false`)
  - `TopBar`에 `"앱 설치"` 버튼 조건부 렌더 및 업데이트/iOS 배너 우선순위
- **빌드 산출물 검증:**
  - `npm run build` 후 `dist/manifest.webmanifest`, `dist/sw.js`, `dist/icons/*.png` 존재 확인
  - `manifest.webmanifest`의 `start_url`/`scope`/`id`가 `"./"`이고 모든 아이콘 `src`에 선행 `/`가 없는지 확인
  - 생성된 `dist/sw.js` 프리캐시 목록에 `pdf.worker.min`이 포함되어 있는지 확인
- **수동 점검 (`npm run preview`):**
  - Chrome DevTools → Application → Manifest / Service Workers 오류 없음 확인
  - Offline 체크 후 새로고침 → 이미지/PDF 업로드·축척 맞추기·가구 배치·PNG 내보내기 동작 및 자동 축척 오프라인 문구 확인
  - 360px 뷰포트에서 가로 스크롤 없음 확인

---

## 6. 구현자에게 맡기는 사항

- `.pwa-banner`의 세부 패딩·폰트 크기·배경 톤(기존 `src/index.css`의 `--surface`, `--border`, `--accent`, `--accent-bg`, 44px 터치 영역 규칙을 따름).
- `public/icons/*.png` 4종을 생성할 일회성 래스터라이즈 수단(최종 커밋되는 PNG 4파일이 5.1의 크기·불투명 배경·maskable 80% 안전 영역 기준을 만족하면 됨).
- `src/pwa/` 하위 파일 분할과 `virtual:pwa-register/react`를 Vitest에서 안전하게 분리하기 위한 어댑터·tsconfig 타입 선언 방식.
