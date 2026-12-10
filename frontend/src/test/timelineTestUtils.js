import { act } from '@testing-library/react'
import { vi } from 'vitest'

// jsdom has no layout: the timeline tests lay the grid out by hand (2 px per minute from
// 09:00, columns 112 px wide, the first one at x = 48, the grid starting at y = 100).
export const COLUMN_TOP = 100
export const COLUMN_LEFT = 48
export const COLUMN_WIDTH = 112

export function stubLayout() {
  // Scripted events have no real pointer behind them, and jsdom refuses to capture those.
  Element.prototype.setPointerCapture ??= () => {}
  vi.spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {})
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top })
    if (this.getAttribute('role') === 'region') return box(0, 0, 400, 600)
    const column = this.closest?.('[data-column]')
    if (column) {
      const index = [...document.querySelectorAll('[data-column]')].indexOf(column)
      const left = COLUMN_LEFT + index * COLUMN_WIDTH
      if (this === column) return box(left, COLUMN_TOP, COLUMN_WIDTH, 1440)
      return box(left, COLUMN_TOP + parseFloat(this.style.top || 0), COLUMN_WIDTH, parseFloat(this.style.height || 0))
    }
    return box(0, 0, 0, 0)
  })
}

/** The y of a time of day (HH:MM) on the stubbed grid. */
export const yOf = (time) => {
  const [h, m] = time.split(':').map(Number)
  return COLUMN_TOP + (h * 60 + m - 540) * 2
}
/** The x of the middle of column `column` (0 = first). */
export const xOf = (column) => COLUMN_LEFT + column * COLUMN_WIDTH + 56

export function pointer(type, target, init) {
  const Ctor = window.PointerEvent ?? window.MouseEvent
  const event = new Ctor(type, { bubbles: true, cancelable: true, button: 0, ...init })
  if (event.pointerId === undefined) Object.defineProperty(event, 'pointerId', { value: init.pointerId })
  if (event.pointerType === undefined) Object.defineProperty(event, 'pointerType', { value: init.pointerType })
  act(() => {
    target.dispatchEvent(event)
  })
}
export const mouse = { pointerId: 1, pointerType: 'mouse' }
export const touch = { pointerId: 2, pointerType: 'touch' }
