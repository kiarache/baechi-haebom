export type PwaBannerProps = {
  needRefresh: boolean
  onApplyUpdate: () => void
  onDismissUpdate: () => void
  showIosGuide: boolean
  onDismissIosGuide: () => void
}

// 업데이트 배너가 iOS 설치 안내보다 우선한다. 둘 다 없으면 캔버스 공간을 쓰지 않는다.
export function PwaBanner({
  needRefresh,
  onApplyUpdate,
  onDismissUpdate,
  showIosGuide,
  onDismissIosGuide,
}: PwaBannerProps) {
  if (needRefresh) {
    return (
      <div className="pwa-banner" role="status">
        <span className="pwa-banner-text">새 버전이 준비되었습니다.</span>
        <span className="pwa-banner-actions">
          <button type="button" onClick={onApplyUpdate}>
            새로고침
          </button>
          <button type="button" onClick={onDismissUpdate}>
            나중에
          </button>
        </span>
      </div>
    )
  }

  if (showIosGuide) {
    return (
      <div className="pwa-banner" role="status">
        <span className="pwa-banner-text">
          {'홈 화면에 추가해 앱처럼 쓸 수 있어요: Safari 공유 버튼 → "홈 화면에 추가"'}
        </span>
        <span className="pwa-banner-actions">
          <button type="button" onClick={onDismissIosGuide}>
            닫기
          </button>
        </span>
      </div>
    )
  }

  return null
}
