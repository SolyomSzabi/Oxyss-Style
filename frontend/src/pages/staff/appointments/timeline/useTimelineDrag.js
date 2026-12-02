import { useCallback, useEffect, useRef, useState } from 'react'

import { pxToMinute, snap, toMinutes } from '../../../../lib/timeline.js'

// Touch and pen: a booking is picked up after a short hold; moving earlier is a scroll.
export const HOLD_MS = 350
export const HOLD_SLOP_PX = 8
// Mouse: picked up as soon as the pointer has moved a little.
export const MOUSE_SLOP_PX = 4
// Auto-scroll while dragging near the edges of the scroll container.
export const EDGE_PX = 48
export const MAX_SCROLL_PX = 14

/** Scroll speed (px per frame, signed) for a pointer `toStart`/`toEnd` px from the two edges. */
function edgeSpeed(toStart, toEnd) {
  if (toStart < EDGE_PX) return -Math.ceil(MAX_SCROLL_PX * (1 - Math.max(toStart, 0) / EDGE_PX))
  if (toEnd < EDGE_PX) return Math.ceil(MAX_SCROLL_PX * (1 - Math.max(toEnd, 0) / EDGE_PX))
  return 0
}

/**
 * Drag a booking to another time or column, with plain pointer events (no library).
 *
 * `contextRef.current` is always { range, date, canDrop(appointment, target) }, read when an
 * event happens, so the hook never goes stale and does not depend on the data. Which bookings
 * may be picked up at all is the caller's business: only give dragPropsFor() to those. `scrollRef` is the grid's scroll container; columns are its [data-column] children.
 *
 * Returns:
 *  - state: null, or { appointment, target: { barberId, date, minute }, verdict, phase }
 *    where phase is 'dragging' (pointer down) or 'confirm' (dropped on a valid place; the
 *    caller asks Save/Cancel and calls cancel() when done);
 *  - dragPropsFor(appointment): the pick-up props for a booking block button;
 *  - cancel(): drop the pending move.
 */
export function useTimelineDrag({ scrollRef, contextRef }) {
  const [state, setState] = useState(null)
  const stateRef = useRef(null)
  const session = useRef(null)
  const suppressClick = useRef(false)

  const publish = useCallback((next) => {
    stateRef.current = next
    setState(next)
  }, [])

  // Where the dragged block would land for the pointer's current position.
  const locate = useCallback(
    (s) => {
      const container = scrollRef.current
      const columns = container ? [...container.querySelectorAll('[data-column]')] : []
      if (columns.length === 0) return null
      const { range, date, canDrop } = contextRef.current
      const rects = columns.map((column) => column.getBoundingClientRect())
      let index = rects.findIndex((rect) => s.x >= rect.left && s.x < rect.right)
      if (index === -1) index = s.x < rects[0].left ? 0 : columns.length - 1
      const duration = s.appointment.duration_minutes
      const raw = snap(pxToMinute(s.y - s.grabY - rects[index].top, range.start))
      const minute = Math.min(Math.max(raw, range.start), Math.max(range.start, range.end - duration))
      const target = { barberId: columns[index].dataset.barber, date, minute }
      const same = target.barberId === s.appointment.barber_id && minute === toMinutes(s.appointment.time)
      const verdict = same ? { ok: false, reason: null, same: true } : canDrop(s.appointment, target)
      return { target, verdict }
    },
    [scrollRef, contextRef],
  )

  const update = useCallback(
    (s) => {
      const found = locate(s)
      if (!found) return
      const current = stateRef.current
      if (
        current?.phase === 'dragging' &&
        current.target.barberId === found.target.barberId &&
        current.target.minute === found.target.minute &&
        current.verdict.reason === found.verdict.reason &&
        current.verdict.ok === found.verdict.ok
      ) {
        return
      }
      publish({ appointment: s.appointment, ...found, phase: 'dragging' })
    },
    [locate, publish],
  )

  const onPointerDown = useCallback(
    (event, appointment) => {
      if (stateRef.current || session.current) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      const element = event.currentTarget
      const rect = element.getBoundingClientRect()
      const s = {
        pointerId: event.pointerId,
        type: event.pointerType,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        grabY: event.clientY - rect.top,
        appointment,
        element,
        dragging: false,
        timer: null,
        raf: null,
      }
      session.current = s

      function tick() {
        const container = scrollRef.current
        if (container) {
          const box = container.getBoundingClientRect()
          const dx = edgeSpeed(s.x - box.left, box.right - s.x)
          const dy = edgeSpeed(s.y - box.top, box.bottom - s.y)
          if (dx || dy) {
            container.scrollLeft += dx
            container.scrollTop += dy
            update(s)
          }
        }
        s.raf = requestAnimationFrame(tick)
      }

      function pickUp() {
        if (s.dragging) return
        s.dragging = true
        clearTimeout(s.timer)
        s.element.setPointerCapture?.(s.pointerId)
        navigator.vibrate?.(10)
        update(s)
        s.raf = requestAnimationFrame(tick)
      }

      function finish(drop) {
        const wasDragging = s.dragging
        s.detach()
        if (!wasDragging) return // a tap or a scroll: nothing to undo
        // The click that follows a drag must not open the sheet.
        suppressClick.current = true
        setTimeout(() => {
          suppressClick.current = false
        }, 400)
        const found = drop ? locate(s) : null
        if (found?.verdict.ok) publish({ appointment, ...found, phase: 'confirm' })
        else publish(null) // refused, unchanged or cancelled: snap back
      }

      const move = (e) => {
        if (e.pointerId !== s.pointerId) return
        s.x = e.clientX
        s.y = e.clientY
        if (s.dragging) {
          update(s)
          return
        }
        const distance = Math.hypot(s.x - s.startX, s.y - s.startY)
        if (s.type === 'mouse') {
          if (distance > MOUSE_SLOP_PX) pickUp()
        } else if (distance > HOLD_SLOP_PX) {
          s.detach() // the finger is scrolling
        }
      }
      const up = (e) => {
        if (e.pointerId !== s.pointerId) return
        s.x = e.clientX
        s.y = e.clientY
        finish(true)
      }
      const cancel = (e) => {
        if (e.pointerId === s.pointerId) finish(false)
      }
      // Only while a booking is held does the page stop scrolling under the finger.
      const touch = (e) => {
        if (s.dragging && e.cancelable) e.preventDefault()
      }

      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('touchmove', touch, { passive: false })
      s.detach = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('touchmove', touch)
        clearTimeout(s.timer)
        cancelAnimationFrame(s.raf)
        if (session.current === s) session.current = null
      }
      if (s.type !== 'mouse') s.timer = setTimeout(pickUp, HOLD_MS)
    },
    [locate, publish, scrollRef, update],
  )

  useEffect(
    () => () => {
      session.current?.detach()
    },
    [],
  )

  const dragPropsFor = useCallback(
    (appointment) => {
      return {
        'data-draggable': 'true',
        onPointerDown: (event) => onPointerDown(event, appointment),
        // No long-press menu on touch screens.
        onContextMenu: (event) => event.preventDefault(),
        onClickCapture: (event) => {
          if (!suppressClick.current) return
          event.stopPropagation()
          event.preventDefault()
        },
      }
    },
    [onPointerDown],
  )

  const cancel = useCallback(() => publish(null), [publish])

  return { state, dragPropsFor, cancel }
}
