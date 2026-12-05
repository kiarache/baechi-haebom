# 배치해봄

LH 임대주택 평면도 위에 실제 cm 크기의 가구를 배치하고 저장·PNG 내보내기까지 할 수 있는 정적 웹앱입니다.

> LH와 무관한 비공식 서비스입니다. 배치 결과는 참고용이며 실측이 필요합니다.

## 실행 방법

```sh
npm install
npm run dev      # 개발 서버
npm test         # 테스트
npm run build    # dist/ 빌드
```

## 배포 방법

GitHub 저장소의 Settings → Pages → Source를 **GitHub Actions**로 설정한 뒤 `main` 브랜치에 push하면 `.github/workflows/deploy.yml`이 테스트·빌드 후 `dist/`를 GitHub Pages에 배포합니다.

## 사용 순서

1. **평면도 올리기** — 이미지(PNG/JPEG/WebP) 또는 PDF 첫 페이지를 올립니다.
2. **축척 맞추기** — 치수를 아는 벽의 양 끝 두 점을 찍고 실제 길이를 입력합니다.
3. **가구 추가** — 프리셋을 고르거나 이름·가로·세로를 직접 입력한 뒤 캔버스에서 드래그·회전합니다.
4. **저장 / PNG** — 프로젝트는 브라우저에 자동 저장되고, PNG로 내보낼 수 있습니다.
