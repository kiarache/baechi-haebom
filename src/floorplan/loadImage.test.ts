import { afterEach, expect, test, vi } from 'vitest'
import { fitWithin, imageFileToDataUrl, loadImageFile } from './loadImage'

test('큰 가로 이미지 축소', () => {
  expect(fitWithin(4000, 3000, 2000)).toEqual({ w: 2000, h: 1500 })
})
test('큰 세로 이미지 축소', () => {
  expect(fitWithin(1000, 5000, 2000)).toEqual({ w: 400, h: 2000 })
})
test('작은 이미지는 그대로', () => {
  expect(fitWithin(800, 600, 2000)).toEqual({ w: 800, h: 600 })
})
test('지원하지 않는 형식 거부', async () => {
  await expect(imageFileToDataUrl(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow(
    '지원하지 않는 파일 형식입니다.',
  )
})
test('최대 변과 같은 정사각 이미지는 그대로', () => {
  expect(fitWithin(2000, 2000, 2000)).toEqual({ w: 2000, h: 2000 })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('loadImageFile은 지원하지 않는 형식을 거부한다', async () => {
  await expect(loadImageFile(new File(['x'], 'a.gif', { type: 'image/gif' }))).rejects.toThrow(
    '지원하지 않는 파일 형식입니다.',
  )
})

test('loadImageFile은 decode 실패 시 ObjectURL을 즉시 해제하고 이미지 오류를 던진다', async () => {
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 0
      naturalHeight = 0
      src = ''
      async decode() {
        throw new Error('decode failed')
      }
    },
  )
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:broken')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

  await expect(loadImageFile(new File(['x'], 'a.png', { type: 'image/png' }))).rejects.toThrow(
    '이미지를 열 수 없습니다.',
  )
  expect(revoke).toHaveBeenCalledTimes(1)
  expect(revoke).toHaveBeenCalledWith('blob:broken')
})

test('loadImageFile은 원본 크기를 반환하고 cleanup은 멱등이다', async () => {
  class FakeImage {
    naturalWidth = 1600
    naturalHeight = 900
    src = ''
    async decode() {}
  }
  vi.stubGlobal('Image', FakeImage)
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:image')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

  const loaded = await loadImageFile(new File(['x'], 'a.png', { type: 'image/png' }))
  expect(loaded).toMatchObject({ widthPx: 1600, heightPx: 900 })
  expect(loaded.source).toBeInstanceOf(FakeImage)

  loaded.cleanup()
  loaded.cleanup()
  expect(revoke).toHaveBeenCalledTimes(1)
  expect(revoke).toHaveBeenCalledWith('blob:image')
})
