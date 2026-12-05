import { expect, test } from 'vitest'
import { pdfFileToDataUrl } from './pdfToImage'

test('지원하지 않는 형식 거부', async () => {
  await expect(pdfFileToDataUrl(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow(
    '지원하지 않는 파일 형식입니다.',
  )
})
