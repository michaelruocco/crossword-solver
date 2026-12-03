import { act, renderHook } from '@testing-library/react'
import type { Dispatch, SetStateAction } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiClient, type Puzzle, type PuzzleAttempt, type PuzzleAttemptSummary } from '../apiClient'
import { useAttemptDetailsRequest } from './usePuzzlePageRequests'

vi.mock('../apiClient', () => ({
  apiClient: {
    getAttempt: vi.fn(),
  },
}))

const puzzle: Puzzle = {
  id: 'puzzle-1',
  name: 'Test puzzle',
  createdAt: '2026-10-18T09:30:00Z',
  grid: { numberOfRows: 1, numberOfColumns: 1, cells: [] },
  clues: [],
  words: [],
}

const attempt: PuzzleAttempt = {
  id: 'attempt-1',
  createdAt: '2026-10-18T09:30:00Z',
  solving: true,
  puzzle,
  answerCount: 0,
  answers: [],
}

const setAttemptSummaries: Dispatch<SetStateAction<PuzzleAttemptSummary[]>> = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

test('does not poll without a selected attempt or when the attempt is not solving', async () => {
  const noSelection = renderHook(() => useAttemptDetailsRequest('puzzle-1', null, setAttemptSummaries))
  expect(apiClient.getAttempt).not.toHaveBeenCalled()
  noSelection.unmount()

  vi.mocked(apiClient.getAttempt).mockResolvedValueOnce({ ...attempt, solving: false })
  const notSolving = renderHook(() => useAttemptDetailsRequest('puzzle-1', attempt.id, setAttemptSummaries))
  await act(async () => {
    await Promise.resolve()
  })

  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000)
  })

  expect(apiClient.getAttempt).toHaveBeenCalledOnce()
  expect(notSolving.result.current.attemptDetails).toEqual({
    attemptId: attempt.id,
    status: 'ready',
    attempt: { ...attempt, solving: false },
  })
  notSolving.unmount()
})

test.each([
  [new Error('Attempt refresh failed'), 'Attempt refresh failed'],
  ['offline', 'Unable to refresh puzzle attempt.'],
] as const)('reports a polling error and keeps retrying after %s', async (error, message) => {
  vi.mocked(apiClient.getAttempt)
    .mockResolvedValueOnce(attempt)
    .mockRejectedValueOnce(error)
    .mockResolvedValueOnce({ ...attempt, solving: false, answerCount: 1 })
  const hook = renderHook(() => useAttemptDetailsRequest('puzzle-1', attempt.id, setAttemptSummaries))

  await act(async () => {
    await Promise.resolve()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
  expect(hook.result.current.attemptPollingError).toBe(message)

  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })

  expect(hook.result.current.attemptPollingError).toBe('')
  expect(hook.result.current.attemptDetails).toEqual({
    attemptId: attempt.id,
    status: 'ready',
    attempt: { ...attempt, solving: false, answerCount: 1 },
  })
  expect(apiClient.getAttempt).toHaveBeenCalledTimes(3)
  hook.unmount()
})

test('reports a response for a different attempt and stops updating after unmount', async () => {
  let resolvePoll: (updatedAttempt: PuzzleAttempt) => void = () => undefined
  vi.mocked(apiClient.getAttempt)
    .mockResolvedValueOnce(attempt)
    .mockResolvedValueOnce({ ...attempt, id: 'attempt-2' })
    .mockImplementationOnce(() => new Promise((resolve) => {
      resolvePoll = resolve
    }))
  const hook = renderHook(() => useAttemptDetailsRequest('puzzle-1', attempt.id, setAttemptSummaries))

  await act(async () => {
    await Promise.resolve()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })

  expect(hook.result.current.attemptPollingError).toBe(
    'Attempt API returned a different attempt while polling.',
  )

  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
  const pollSignal = vi.mocked(apiClient.getAttempt).mock.calls[2][2]
  hook.unmount()
  expect(pollSignal?.aborted).toBe(true)

  await act(async () => {
    resolvePoll({ ...attempt, solving: false })
    await Promise.resolve()
  })
  expect(apiClient.getAttempt).toHaveBeenCalledTimes(3)
})

test('does not report or retry a polling failure after unmount', async () => {
  let rejectPoll: (error: Error) => void = () => undefined
  vi.mocked(apiClient.getAttempt)
    .mockResolvedValueOnce(attempt)
    .mockImplementationOnce(() => new Promise((_resolve, reject) => {
      rejectPoll = reject
    }))
  const hook = renderHook(() => useAttemptDetailsRequest('puzzle-1', attempt.id, setAttemptSummaries))

  await act(async () => {
    await Promise.resolve()
  })
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
  const pollSignal = vi.mocked(apiClient.getAttempt).mock.calls[1][2]
  hook.unmount()
  expect(pollSignal?.aborted).toBe(true)

  await act(async () => {
    rejectPoll(new Error('Request aborted'))
    await Promise.resolve()
  })
  expect(apiClient.getAttempt).toHaveBeenCalledTimes(2)
})
