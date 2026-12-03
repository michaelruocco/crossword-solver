import { act, renderHook } from '@testing-library/react'
import type { SetStateAction } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { apiClient, type Puzzle, type PuzzleAttempt, type PuzzleAttemptSummary, type PuzzleClue } from '../apiClient'
import type { AttemptDetailsState } from './usePuzzlePageRequests'
import { usePuzzlePageActions } from './usePuzzlePageActions'

vi.mock('../apiClient', () => ({
  apiClient: {
    createAttempt: vi.fn(),
    startAutomaticAnswers: vi.fn(),
    postAttemptAnswer: vi.fn(),
    deleteAttemptAnswer: vi.fn(),
  },
}))

const puzzle: Puzzle = {
  id: 'puzzle-1',
  name: 'Test puzzle',
  createdAt: '2026-10-18T09:30:00Z',
  grid: { numberOfRows: 1, numberOfColumns: 3, cells: [] },
  clues: [{ id: 1, direction: 'ACROSS', text: 'A clue', lengths: [3] }],
  words: [],
}

const attempt: PuzzleAttempt = {
  id: 'attempt-1',
  createdAt: '2026-10-18T09:30:00Z',
  solving: false,
  puzzle,
  answerCount: 0,
  answers: [],
}

const summary: PuzzleAttemptSummary = {
  id: attempt.id,
  createdAt: attempt.createdAt,
  solving: false,
  answerCount: 0,
  clueCount: 1,
}

const clue: PuzzleClue = puzzle.clues[0]

type ActionOptions = Parameters<typeof usePuzzlePageActions>[0]
type RenderOptions = Partial<Pick<ActionOptions,
  'selectedAttemptId' | 'selectedAttemptSolving' | 'selectedClueKey' | 'displayedAnswer'
>>

function resolveUpdate<T>(update: SetStateAction<T>, current: T): T {
  if (typeof update === 'function') {
    return (update as (previous: T) => T)(current)
  }
  return update
}

function renderActions(renderOptions: RenderOptions = {}, initialSummaries = [summary]) {
  const selectedAttemptId = renderOptions.selectedAttemptId === undefined
    ? attempt.id
    : renderOptions.selectedAttemptId
  let selectedAttemptIdState = selectedAttemptId
  let attemptDetails: AttemptDetailsState | null = selectedAttemptId
    ? { attemptId: selectedAttemptId, status: 'ready', attempt: { ...attempt, id: selectedAttemptId } }
    : null
  let attemptSummaries = initialSummaries
  let answerDrafts: Record<string, string[]> = {
    'unselected:ACROSS-1': ['C', 'A', 'T'],
    'attempt-1:ACROSS-1': ['D', 'O', 'G'],
  }
  const setAttemptSummaries: ActionOptions['setAttemptSummaries'] = (update) => {
    attemptSummaries = resolveUpdate(update, attemptSummaries)
  }
  const setAttemptDetails: ActionOptions['setAttemptDetails'] = (update) => {
    attemptDetails = resolveUpdate(update, attemptDetails)
  }
  const setAnswerDrafts: ActionOptions['setAnswerDrafts'] = (update) => {
    answerDrafts = resolveUpdate(update, answerDrafts)
  }
  const options: ActionOptions = {
    puzzleId: 'puzzle-1',
    selectedAttemptId,
    selectedAttemptSolving: renderOptions.selectedAttemptSolving ?? false,
    setSelectedAttemptId: (update) => {
      selectedAttemptIdState = resolveUpdate(update, selectedAttemptIdState)
    },
    setAttemptSummaries,
    setAttemptSummariesState: () => undefined,
    setAttemptSummariesError: () => undefined,
    setAttemptDetails,
    setAttemptHistoryOpen: () => undefined,
    setSelectedClue: () => undefined,
    setAnswerDrafts,
    selectedClueKey: renderOptions.selectedClueKey ?? `${attempt.id}:ACROSS-1`,
    displayedAnswer: renderOptions.displayedAnswer ?? 'cat',
  }
  const hook = renderHook(() => usePuzzlePageActions(options))

  return {
    ...hook,
    get attemptDetails() {
      return attemptDetails
    },
    get attemptSummaries() {
      return attemptSummaries
    },
    get answerDrafts() {
      return answerDrafts
    },
    get selectedAttemptId() {
      return selectedAttemptIdState
    },
  }
}

beforeEach(() => {
  vi.resetAllMocks()
})

test('creates an attempt and moves drafts from the unselected scope', async () => {
  const createdAttempt = { ...attempt, id: 'attempt-2', createdAt: '2026-10-19T09:30:00Z' }
  vi.mocked(apiClient.createAttempt).mockResolvedValueOnce(createdAttempt)
  const hook = renderActions()

  await act(async () => {
    await hook.result.current.createAttempt()
  })

  expect(apiClient.createAttempt).toHaveBeenCalledWith('puzzle-1')
  expect(hook.attemptSummaries.map(({ id }) => id)).toEqual(['attempt-1', 'attempt-2'])
  expect(hook.answerDrafts).toEqual({
    'attempt-2:ACROSS-1': ['C', 'A', 'T'],
    'attempt-1:ACROSS-1': ['D', 'O', 'G'],
  })
  expect(hook.selectedAttemptId).toBe('attempt-2')
  expect(hook.result.current.creatingAttempt).toBe(false)
})

test('does not change attempts or answers while the selected attempt is solving', async () => {
  const hook = renderActions({ selectedAttemptSolving: true })

  await act(async () => {
    await hook.result.current.createAttempt()
    await hook.result.current.startAutomaticAnswers(attempt)
    await hook.result.current.submitAnswer(attempt, clue)
    await hook.result.current.deleteAnswer(attempt, clue)
  })

  expect(apiClient.createAttempt).not.toHaveBeenCalled()
  expect(apiClient.startAutomaticAnswers).not.toHaveBeenCalled()
  expect(apiClient.postAttemptAnswer).not.toHaveBeenCalled()
  expect(apiClient.deleteAttemptAnswer).not.toHaveBeenCalled()
})

test('blocks other write actions while automatic solving is starting', async () => {
  let resolveStart: (updatedAttempt: PuzzleAttempt) => void = () => undefined
  vi.mocked(apiClient.startAutomaticAnswers).mockImplementationOnce(() => new Promise((resolve) => {
    resolveStart = resolve
  }))
  const hook = renderActions()

  act(() => {
    void hook.result.current.startAutomaticAnswers(attempt)
  })
  expect(hook.result.current.startingAutomaticAnswers).toBe(true)

  await act(async () => {
    await hook.result.current.createAttempt()
    await hook.result.current.startAutomaticAnswers(attempt)
    await hook.result.current.submitAnswer(attempt, clue)
    await hook.result.current.deleteAnswer(attempt, clue)
  })

  expect(apiClient.startAutomaticAnswers).toHaveBeenCalledOnce()
  expect(apiClient.createAttempt).not.toHaveBeenCalled()
  expect(apiClient.postAttemptAnswer).not.toHaveBeenCalled()
  expect(apiClient.deleteAttemptAnswer).not.toHaveBeenCalled()

  await act(async () => {
    resolveStart({ ...attempt, solving: true })
  })
  expect(hook.result.current.startingAutomaticAnswers).toBe(false)
})

test('updates the matching attempt details and summary after starting automatic answers', async () => {
  const updatedAttempt = { ...attempt, solving: true, answerCount: 1 }
  vi.mocked(apiClient.startAutomaticAnswers).mockResolvedValueOnce(updatedAttempt)
  const hook = renderActions()

  await act(async () => {
    await hook.result.current.startAutomaticAnswers(attempt)
  })

  expect(apiClient.startAutomaticAnswers).toHaveBeenCalledWith('puzzle-1', attempt.id)
  expect(hook.attemptDetails).toEqual({
    attemptId: attempt.id,
    status: 'ready',
    attempt: updatedAttempt,
  })
  expect(hook.attemptSummaries).toEqual([{ ...summary, solving: true, answerCount: 1 }])
})

test('does not overwrite details or summaries for another attempt', async () => {
  const otherAttemptId = 'attempt-2'
  const otherSummary = { ...summary, id: otherAttemptId }
  const hook = renderActions({ selectedAttemptId: otherAttemptId }, [otherSummary])
  vi.mocked(apiClient.startAutomaticAnswers).mockResolvedValueOnce({ ...attempt, solving: true })

  await act(async () => {
    await hook.result.current.startAutomaticAnswers(attempt)
  })

  expect(hook.attemptDetails?.attemptId).toBe(otherAttemptId)
  expect(hook.attemptSummaries).toEqual([otherSummary])
})

test('reports mismatched automatic solver responses and non-Error failures', async () => {
  vi.mocked(apiClient.startAutomaticAnswers).mockResolvedValueOnce({ ...attempt, id: 'attempt-2' })
  const mismatchHook = renderActions()

  await act(async () => {
    await mismatchHook.result.current.startAutomaticAnswers(attempt)
  })
  expect(mismatchHook.result.current.attemptError).toBe('Automatic solver returned a different attempt.')

  vi.mocked(apiClient.startAutomaticAnswers).mockRejectedValueOnce('offline')
  const errorHook = renderActions()
  await act(async () => {
    await errorHook.result.current.startAutomaticAnswers(attempt)
  })
  expect(errorHook.result.current.attemptError).toBe('Unable to start automatic answers.')
})

test('submits a normalized answer, updates its summary, and clears its draft', async () => {
  const updatedAttempt = { ...attempt, answerCount: 1, answers: [{ id: '1A', value: 'CAT' }] }
  vi.mocked(apiClient.postAttemptAnswer).mockResolvedValueOnce(updatedAttempt)
  const hook = renderActions({ displayedAnswer: ' cat ' })

  await act(async () => {
    await hook.result.current.submitAnswer(attempt, clue)
  })

  expect(apiClient.postAttemptAnswer).toHaveBeenCalledWith('puzzle-1', attempt.id, { id: '1A', value: 'CAT' })
  expect(hook.attemptSummaries).toEqual([{ ...summary, answerCount: 1 }])
  expect(hook.answerDrafts).toEqual({ 'unselected:ACROSS-1': ['C', 'A', 'T'] })
  expect(hook.result.current.savingAnswer).toBe(false)
})

test('reports answer-save failures', async () => {
  vi.mocked(apiClient.postAttemptAnswer).mockRejectedValueOnce(new Error('Answer rejected'))
  const hook = renderActions()

  await act(async () => {
    await hook.result.current.submitAnswer(attempt, clue)
  })

  expect(hook.result.current.answerError).toBe('Answer rejected')
  expect(hook.result.current.savingAnswer).toBe(false)
})

test('reports answer-delete failures without an Error', async () => {
  vi.mocked(apiClient.deleteAttemptAnswer).mockRejectedValueOnce('offline')
  const hook = renderActions()

  await act(async () => {
    await hook.result.current.deleteAnswer(attempt, clue)
  })

  expect(hook.result.current.answerError).toBe('Unable to delete saved answer.')
  expect(hook.result.current.deletingAnswer).toBe(false)
})
