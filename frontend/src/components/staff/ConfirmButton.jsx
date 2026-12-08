import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * A button that needs a second tap before it does anything (no window.confirm).
 * It disarms itself after a few seconds or when focus leaves it.
 */
export default function ConfirmButton({ children, onConfirm, disabled = false, className = '' }) {
  const { t } = useTranslation('staff')
  const [armed, setArmed] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  function disarm() {
    clearTimeout(timer.current)
    setArmed(false)
  }

  function onClick() {
    if (!armed) {
      setArmed(true)
      timer.current = setTimeout(() => setArmed(false), 5000)
      return
    }
    disarm()
    onConfirm()
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onBlur={disarm}
      className={`${className} ${armed ? 'bg-oxblood text-bone hover:bg-oxblood-hover' : ''}`}
    >
      {armed ? t('common.confirmAgain') : children}
    </button>
  )
}
