import { describe, expect, test } from 'vitest'
import {
  DEFAULT_ITEM_COLOR,
  ITEM_COLORS,
  getItemColorStyle,
  isItemColor,
  resolveItemColor,
} from './colors'

describe('가구 색상 팔레트', () => {
  test('6종 팔레트이며 purple은 기존 캔버스 색상과 일치한다', () => {
    expect(ITEM_COLORS.map(color => color.id)).toEqual([
      'purple',
      'blue',
      'green',
      'orange',
      'pink',
      'gray',
    ])
    const purple = ITEM_COLORS.find(color => color.id === 'purple')
    expect(purple).toMatchObject({
      label: '보라',
      fill: 'rgba(124, 58, 237, 0.16)',
      selectedFill: 'rgba(124, 58, 237, 0.34)',
      stroke: '#7c3aed',
      selectedStroke: '#4c1d95',
      swatch: '#7c3aed',
    })
  })

  test('isItemColor는 6종 문자열만 허용한다', () => {
    expect(isItemColor('blue')).toBe(true)
    expect(isItemColor('purple')).toBe(true)
    expect(isItemColor('red')).toBe(false)
    expect(isItemColor(123)).toBe(false)
    expect(isItemColor(undefined)).toBe(false)
  })

  test('값이 없으면 purple로 해석한다', () => {
    expect(DEFAULT_ITEM_COLOR).toBe('purple')
    expect(resolveItemColor(undefined)).toBe('purple')
    expect(resolveItemColor('green')).toBe('green')
    expect(getItemColorStyle(undefined).id).toBe('purple')
    expect(getItemColorStyle('orange').label).toBe('주황')
  })
})
