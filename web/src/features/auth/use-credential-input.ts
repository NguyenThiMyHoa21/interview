import { useState, type ChangeEvent, type ClipboardEvent } from 'react'
import { hasUnsupportedCharacters } from './credentials'

function insertedText(previous: string, next: string) {
  let start = 0
  let end = 0
  const sharedLength = Math.min(previous.length, next.length)
  while (start < sharedLength && previous[start] === next[start]) start++
  while (start + end < sharedLength && previous.at(-1 - end) === next.at(-1 - end)) end++
  return next.slice(start, next.length - end)
}

/** Keep the last accepted value. Existing accounts can paste their exact older credentials. */
export function useCredentialInput(
  value: string,
  onValueChange: (value: string) => void,
  allowLegacyPaste = false,
) {
  const [blocked, setBlocked] = useState(false)

  return {
    blocked,
    onChange(event: ChangeEvent<HTMLInputElement>) {
      const next = event.currentTarget.value
      const checked = allowLegacyPaste ? insertedText(value, next) : next
      if (hasUnsupportedCharacters(checked)) {
        setBlocked(true)
        return
      }
      setBlocked(false)
      onValueChange(next)
    },
    onPaste(event: ClipboardEvent<HTMLInputElement>) {
      const text = event.clipboardData.getData('text')
      if (!hasUnsupportedCharacters(text)) return
      event.preventDefault()
      if (event.currentTarget.readOnly) return
      if (allowLegacyPaste) {
        setBlocked(false)
        onValueChange(text)
      } else {
        setBlocked(true)
      }
    },
  }
}
