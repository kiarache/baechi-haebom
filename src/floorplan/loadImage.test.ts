import { expect, test } from 'vitest'
import { fitWithin, imageFileToDataUrl } from './loadImage'

test('큰 가로 이미지 축소', () => { expect(fitWithin(4000, 3000, 2000)).toEqual({ w: 2000, h: 1500 }) })
test('큰 세로 이미지 축소', () => { expect(fitWithin(1000, 5000, 2000)).toEqual({ w: 400, h: 2000 }) })
test('작은 이미지는 그대로', () => { expect(fitWithin(800, 600, 2000)).toEqual({ w: 800, h: 600 }) })
test('지원하지 않는 형식 거부', async () => {
  await expect(imageFileToDataUrl(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow('지원하지 않는 파일 형식입니다.')
})
test('최대 변과 같은 정사각 이미지는 그대로', () => { expect(fitWithin(2000, 2000, 2000)).toEqual({ w: 2000, h: 2000 }) })
