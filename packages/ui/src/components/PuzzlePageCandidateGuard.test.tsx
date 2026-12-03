import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { apiClient, type Puzzle, type PuzzleAttempt, type PuzzleAttemptSummary, type PuzzleCandidateAnswer, type PuzzleClue } from '../apiClient'
import { PuzzlePage } from './PuzzlePage'

const testData = vi.hoisted(() => {
  const clue = { id: 1, direction: 'ACROSS' as const, text: 'A clue', lengths: [3] }
  const candidate = { id: '1A', value: 'CAT', confidenceScore: 90 }
  return {
    clue,
    candidate,
    puzzle: {
      id: 'puzzle-1',
      name: 'Test puzzle',
      createdAt: '2026-10-18T09:30:00Z',
      grid: { numberOfRows: 1, numberOfColumns: 3, cells: [] },
      clues: [clue],
      words: [],
    },
  }
})

const clue = testData.clue satisfies PuzzleClue
const candidate = testData.candidate satisfies PuzzleCandidateAnswer
const puzzle = testData.puzzle satisfies Puzzle

vi.mock('../apiClient', () => ({
  apiClient: {
    getPuzzle: vi.fn().mockResolvedValue(testData.puzzle),
    getAttemptSummaries: vi.fn().mockResolvedValue([]),
    getAttempt: vi.fn(),
    createAttempt: vi.fn(),
    startAutomaticAnswers: vi.fn(),
    postCandidateAnswers: vi.fn(),
    postAttemptAnswer: vi.fn(),
    deleteAttemptAnswer: vi.fn(),
  },
}))

vi.mock('./PuzzleReadyPage', () => ({
  PuzzleReadyPage: (props: {
    onSelectClue: (selectedClue: PuzzleClue) => void
    onSelectCandidate: (answer: PuzzleCandidateAnswer) => void
    onChangeAnswer: (index: number, value: string) => void
    onClearAnswer: () => void
    onAutoSolve: () => void
    attemptLocked: boolean
    draftAnswers: unknown[]
  }) => (
    <>
      <output data-testid="attempt-locked">{String(props.attemptLocked)}</output>
      <output data-testid="draft-count">{props.draftAnswers.length}</output>
      <button type="button" onClick={() => props.onSelectClue(clue)}>Select clue</button>
      <button type="button" onClick={() => props.onSelectCandidate(candidate)}>Select candidate</button>
      <button type="button" onClick={() => props.onChangeAnswer(0, 'X')}>Change draft</button>
      <button type="button" onClick={props.onClearAnswer}>Clear draft</button>
      <button type="button" onClick={props.onAutoSolve}>Auto-solve</button>
    </>
  ),
}))

test('does not submit a selected candidate before its attempt has loaded', async () => {
  render(<PuzzlePage puzzleId={puzzle.id} />)

  fireEvent.click(await screen.findByRole('button', { name: 'Select clue' }))
  fireEvent.click(screen.getByRole('button', { name: 'Select candidate' }))
  fireEvent.click(screen.getByRole('button', { name: 'Auto-solve' }))

  expect(apiClient.postAttemptAnswer).not.toHaveBeenCalled()
  expect(apiClient.startAutomaticAnswers).not.toHaveBeenCalled()
})

test('does not change answer drafts while the loaded attempt is auto-solving', async () => {
  const attemptSummary: PuzzleAttemptSummary = {
    id: 'attempt-1',
    createdAt: '2026-10-18T09:30:00Z',
    solving: true,
    answerCount: 0,
    clueCount: 1,
  }
  const attempt: PuzzleAttempt = {
    id: attemptSummary.id,
    createdAt: attemptSummary.createdAt,
    solving: true,
    puzzle,
    answerCount: 0,
    answers: [],
  }
  vi.mocked(apiClient.getAttemptSummaries).mockResolvedValueOnce([attemptSummary])
  vi.mocked(apiClient.getAttempt).mockResolvedValueOnce(attempt)
  render(<PuzzlePage puzzleId={puzzle.id} />)

  fireEvent.click(await screen.findByRole('button', { name: 'Select clue' }))
  await waitFor(() => expect(screen.getByTestId('attempt-locked').textContent).toBe('true'))
  expect(screen.getByTestId('draft-count').textContent).toBe('0')

  fireEvent.click(screen.getByRole('button', { name: 'Change draft' }))
  expect(screen.getByTestId('draft-count').textContent).toBe('0')
  fireEvent.click(screen.getByRole('button', { name: 'Clear draft' }))
  expect(screen.getByTestId('draft-count').textContent).toBe('0')
})
