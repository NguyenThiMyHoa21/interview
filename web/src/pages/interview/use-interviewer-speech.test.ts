// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError, rawRequest } from '@/api/client'
import { useInterviewerSpeech } from './use-interviewer-speech'

vi.mock('@/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/client')>()),
  rawRequest: vi.fn(),
}))

const request = vi.mocked(rawRequest)
const play = vi.fn()
const pause = vi.fn()
const speak = vi.fn()
const revokeObjectURL = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  play.mockResolvedValue(undefined)
  vi.stubGlobal(
    'Audio',
    class {
      play = play
      pause = pause
      removeAttribute() {}
    },
  )
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:voice'
      static revokeObjectURL = revokeObjectURL
    },
  )
  vi.stubGlobal('speechSynthesis', { speak, getVoices: () => [], cancel: vi.fn() })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('plays the returned audio once in StrictMode and releases it when stopped', async () => {
  request.mockResolvedValue(new Response('audio', { headers: { 'Content-Type': 'audio/mpeg' } }))
  const { result } = renderHook(() => useInterviewerSpeech('session-1', 'question-1', 'ban-mai'), {
    reactStrictMode: true,
  })

  await waitFor(() => expect(result.current.speaking).toBe(true))
  expect(request).toHaveBeenCalledExactlyOnceWith(
    '/sessions/session-1/speech/question-1?voice=ban-mai',
    {
      method: 'POST',
      signal: expect.any(AbortSignal),
    },
  )
  expect(play).toHaveBeenCalledTimes(1)
  expect(speak).not.toHaveBeenCalled()

  act(() => result.current.stopSpeaking())
  expect(pause).toHaveBeenCalledTimes(1)
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:voice')
  expect(result.current.speaking).toBe(false)
})

test('reports VieNeu errors without playing browser speech', async () => {
  request.mockRejectedValue(
    new ApiError(503, {
      code: 'vieneu_not_configured',
      message: 'VieNeu chưa có API key.',
    }),
  )
  const { result } = renderHook(() => useInterviewerSpeech('session-1', 'question-1', ''))

  await waitFor(() => expect(result.current.speechError).toBe('VieNeu chưa có API key.'))
  expect(speak).not.toHaveBeenCalled()
  expect(play).not.toHaveBeenCalled()
})

test('does not play a stale request after the user changes voice', async () => {
  let respond: (response: Response) => void = () => {}
  request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        respond = resolve
      }),
  )
  const replacement = new Response('audio', { headers: { 'Content-Type': 'audio/mpeg' } })
  request.mockResolvedValueOnce(replacement)
  const { rerender, result } = renderHook(
    ({ voice }) => useInterviewerSpeech('session-1', 'question-1', voice),
    { initialProps: { voice: 'ban-mai' } },
  )
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  const signal = request.mock.calls[0]?.[1]?.signal

  rerender({ voice: 'dang-quan' })
  expect(signal?.aborted).toBe(true)
  await waitFor(() => expect(result.current.speaking).toBe(true))
  expect(request).toHaveBeenLastCalledWith(
    '/sessions/session-1/speech/question-1?voice=dang-quan',
    {
      method: 'POST',
      signal: expect.any(AbortSignal),
    },
  )
  await act(async () =>
    respond(new Response('stale audio', { headers: { 'Content-Type': 'audio/mpeg' } })),
  )
  expect(speak).not.toHaveBeenCalled()
  expect(play).toHaveBeenCalledTimes(1)
})
