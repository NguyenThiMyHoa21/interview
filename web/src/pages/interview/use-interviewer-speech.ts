import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, rawRequest } from '@/api/client'

export function useInterviewerSpeech(sessionId: string, itemId: string | undefined, voice: string) {
  const [result, setResult] = useState<{ key: string; error?: string } | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const stopSpeaking = useCallback(() => stopRef.current?.(), [])
  const key = itemId && `${sessionId}/${itemId}/${voice}`

  useEffect(() => {
    if (!itemId || !key) return

    const request = new AbortController()
    let audio: HTMLAudioElement | undefined
    let audioUrl: string | undefined

    const cancel = () => {
      request.abort()
      if (audio) {
        audio.onended = null
        audio.onerror = null
        audio.pause()
        audio.removeAttribute('src')
        audio = undefined
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
        audioUrl = undefined
      }
    }

    const finish = () => {
      cancel()
      setResult(null)
    }
    stopRef.current = finish

    const fail = (error: string) => {
      if (request.signal.aborted) return
      cancel()
      setResult({ key, error })
    }

    const play = async () => {
      if (request.signal.aborted) return
      setResult(null)
      try {
        const voiceQuery = voice ? `?voice=${encodeURIComponent(voice)}` : ''
        const response = await rawRequest(
          `/sessions/${encodeURIComponent(sessionId)}/speech/${encodeURIComponent(itemId)}${voiceQuery}`,
          { method: 'POST', signal: request.signal },
        )
        const blob = await response.blob()
        if (request.signal.aborted) return
        if (!blob.size || !blob.type.startsWith('audio/')) {
          fail('VieNeu chưa trả về âm thanh. Bấm Nhắc lại để thử lại.')
          return
        }

        audioUrl = URL.createObjectURL(blob)
        audio = new Audio(audioUrl)
        audio.onended = finish
        audio.onerror = () => fail('Không phát được âm thanh VieNeu. Bấm Nhắc lại để thử lại.')
        await audio.play()
        if (!request.signal.aborted) setResult({ key })
      } catch (error) {
        if (error instanceof ApiError && error.code.startsWith('vieneu_')) {
          fail(error.message)
        } else if (error instanceof DOMException && error.name === 'NotAllowedError') {
          fail('Trình duyệt chặn tự phát âm thanh. Bấm Nhắc lại để nghe giọng VieNeu.')
        } else {
          fail('Không phát được âm thanh VieNeu. Bấm Nhắc lại để thử lại.')
        }
      }
    }

    // StrictMode can clean up this effect before the first request starts.
    queueMicrotask(() => void play())
    return () => {
      cancel()
      stopRef.current = null
    }
  }, [sessionId, itemId, voice, key])

  const current = result?.key === key ? result : null
  return {
    speaking: !!current && !current.error,
    speechError: current?.error ?? null,
    stopSpeaking,
  }
}
