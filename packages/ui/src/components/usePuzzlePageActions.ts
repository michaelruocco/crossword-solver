import { useState, type Dispatch, type SetStateAction } from 'react'
import { apiClient, type PuzzleAnswer, type PuzzleAttempt, type PuzzleAttemptSummary, type PuzzleClue } from '../apiClient'
import { clueAnswerId, sortAttemptsOldestFirst } from './puzzlePageHelpers'
import type { AttemptDetailsState } from './usePuzzlePageRequests'

type StateSetter<T> = Dispatch<SetStateAction<T>>

type PuzzlePageActionOptions = {
  puzzleId: string
  selectedAttemptId: string | null
  selectedAttemptSolving: boolean
  setSelectedAttemptId: StateSetter<string | null>
  setAttemptSummaries: StateSetter<PuzzleAttemptSummary[]>
  setAttemptSummariesState: StateSetter<'loading' | 'error' | 'ready'>
  setAttemptSummariesError: StateSetter<string>
  setAttemptDetails: StateSetter<AttemptDetailsState | null>
  setAttemptHistoryOpen: StateSetter<boolean>
  setSelectedClue: StateSetter<PuzzleClue | null>
  setAnswerDrafts: StateSetter<Record<string, string[]>>
  selectedClueKey: string
  displayedAnswer: string
}

export function usePuzzlePageActions({
  puzzleId,
  selectedAttemptId,
  selectedAttemptSolving,
  setSelectedAttemptId,
  setAttemptSummaries,
  setAttemptSummariesState,
  setAttemptSummariesError,
  setAttemptDetails,
  setAttemptHistoryOpen,
  setSelectedClue,
  setAnswerDrafts,
  selectedClueKey,
  displayedAnswer,
}: PuzzlePageActionOptions) {
  const [creatingAttempt, setCreatingAttempt] = useState(false)
  const [startingAutomaticAnswers, setStartingAutomaticAnswers] = useState(false)
  const [savingAnswer, setSavingAnswer] = useState(false)
  const [deletingAnswer, setDeletingAnswer] = useState(false)
  const [attemptError, setAttemptError] = useState('')
  const [answerError, setAnswerError] = useState('')

  const selectAttempt = (attemptId: string) => {
    if (selectedAttemptId !== attemptId) {
      setAttemptDetails({ attemptId, status: 'loading' })
    }
    setSelectedAttemptId(attemptId)
    setAttemptHistoryOpen(false)
    setAttemptError('')
    setAnswerError('')
    setSelectedClue(null)
  }

  const createAttempt = async () => {
    if (selectedAttemptSolving || startingAutomaticAnswers) return
    setCreatingAttempt(true)
    setAttemptError('')
    try {
      const created = await apiClient.createAttempt(puzzleId)
      const summary = {
        id: created.id,
        createdAt: created.createdAt,
        solving: created.solving,
        answerCount: created.answerCount,
        clueCount: created.puzzle.clues.length,
      }
      setAttemptSummaries((summaries) => sortAttemptsOldestFirst([
        summary,
        ...summaries.filter((existing) => existing.id !== summary.id),
      ]))
      setAttemptSummariesState('ready')
      setAttemptSummariesError('')
      setAnswerDrafts((drafts) => {
        const updatedDrafts = { ...drafts }
        for (const [key, value] of Object.entries(drafts)) {
          if (key.startsWith('unselected:')) {
            updatedDrafts[`${summary.id}:${key.slice('unselected:'.length)}`] = value
            delete updatedDrafts[key]
          }
        }
        return updatedDrafts
      })
      setSelectedAttemptId(summary.id)
      setAttemptDetails({ attemptId: summary.id, status: 'loading' })
      setAttemptHistoryOpen(false)
    } catch (error) {
      setAttemptError(error instanceof Error ? error.message : 'Unable to create puzzle attempt.')
    } finally {
      setCreatingAttempt(false)
    }
  }

  const startAutomaticAnswers = async (attempt: PuzzleAttempt) => {
    if (selectedAttemptSolving || startingAutomaticAnswers) return
    setStartingAutomaticAnswers(true)
    setAttemptError('')
    try {
      const updatedAttempt = await apiClient.startAutomaticAnswers(puzzleId, attempt.id)
      if (updatedAttempt.id !== attempt.id) {
        throw new Error('Automatic solver returned a different attempt.')
      }
      setAttemptDetails((details) => details?.attemptId === updatedAttempt.id
        ? { attemptId: updatedAttempt.id, status: 'ready', attempt: updatedAttempt }
        : details)
      setAttemptSummaries((summaries) => summaries.map((summary) => (
        summary.id === updatedAttempt.id
          ? { ...summary, solving: updatedAttempt.solving, answerCount: updatedAttempt.answerCount }
          : summary
      )))
    } catch (error) {
      setAttemptError(error instanceof Error ? error.message : 'Unable to start automatic answers.')
    } finally {
      setStartingAutomaticAnswers(false)
    }
  }

  const submitAnswer = async (
    attempt: PuzzleAttempt,
    clue: PuzzleClue,
    answerValue = displayedAnswer,
  ) => {
    if (selectedAttemptSolving || startingAutomaticAnswers) return
    setSavingAnswer(true)
    setAnswerError('')
    const answer: PuzzleAnswer = {
      id: clueAnswerId(clue),
      value: answerValue.trim().toUpperCase(),
    }
    try {
      const updatedAttempt = await apiClient.postAttemptAnswer(puzzleId, attempt.id, answer)
      setAttemptDetails((details) => details?.attemptId === updatedAttempt.id
        ? { attemptId: updatedAttempt.id, status: 'ready', attempt: updatedAttempt }
        : details)
      setAttemptSummaries((summaries) => summaries.map((summary) => (
        summary.id === updatedAttempt.id ? { ...summary, answerCount: updatedAttempt.answerCount } : summary
      )))
      setAnswerDrafts((drafts) => {
        const { [selectedClueKey]: _submittedDraft, ...remainingDrafts } = drafts
        return remainingDrafts
      })
    } catch (error) {
      setAnswerError(error instanceof Error ? error.message : 'Unable to save attempt answer.')
    } finally {
      setSavingAnswer(false)
    }
  }

  const deleteAnswer = async (
    attempt: PuzzleAttempt,
    clue: PuzzleClue,
  ) => {
    if (selectedAttemptSolving || startingAutomaticAnswers) return
    setDeletingAnswer(true)
    setAnswerError('')
    try {
      const updatedAttempt = await apiClient.deleteAttemptAnswer(puzzleId, attempt.id, clueAnswerId(clue))
      setAttemptDetails((details) => details?.attemptId === updatedAttempt.id
        ? { attemptId: updatedAttempt.id, status: 'ready', attempt: updatedAttempt }
        : details)
      setAttemptSummaries((summaries) => summaries.map((summary) => (
        summary.id === updatedAttempt.id ? { ...summary, answerCount: updatedAttempt.answerCount } : summary
      )))
    } catch (error) {
      setAnswerError(error instanceof Error ? error.message : 'Unable to delete saved answer.')
    } finally {
      setDeletingAnswer(false)
    }
  }

  return {
    creatingAttempt,
    startingAutomaticAnswers,
    savingAnswer,
    deletingAnswer,
    attemptError,
    answerError,
    setAnswerError,
    selectAttempt,
    createAttempt,
    startAutomaticAnswers,
    submitAnswer,
    deleteAnswer,
  }
}
