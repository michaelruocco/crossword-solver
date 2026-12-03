import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import type { PuzzleCandidateAnswer, PuzzleClue } from '../apiClient'
import { PuzzleReadyPage } from './PuzzleReadyPage'
import { PuzzlePageStatus } from './PuzzlePageStatus'
import {
  canSubmitAnswer,
  getAnswerStatus,
  getAnswerLength,
  getAttemptLoadError,
  getAttemptLoadStatus,
  getDisplayedAnswerCharacters,
  getLoadedAttempt,
  getPuzzleFromState,
  getPuzzleDraftAnswers,
  getSelectedAttempt,
  getSelectedAttemptNumber,
  getSelectedCrossingCharacters,
  getSelectedSavedAnswer,
  getSelectedWord,
  updateDraftAnswers,
} from './puzzlePageHelpers'
import { usePuzzlePageActions } from './usePuzzlePageActions'
import { usePuzzleCandidateAnswers } from './usePuzzleCandidateAnswers'
import { useAttemptDetailsRequest, useAttemptSummariesRequest, usePuzzleRequest } from './usePuzzlePageRequests'

export function PuzzlePage({ puzzleId }: Readonly<{ puzzleId: string }>) {
  const { state, retry } = usePuzzleRequest(puzzleId)
  const [selectedClue, setSelectedClue] = useState<PuzzleClue | null>(null)
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string[]>>({})
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null)
  const [attemptHistoryOpen, setAttemptHistoryOpen] = useState(false)
  const {
    attemptSummaries,
    setAttemptSummaries,
    attemptSummariesState,
    setAttemptSummariesState,
    attemptSummariesError,
    setAttemptSummariesError,
  } = useAttemptSummariesRequest(puzzleId, setSelectedAttemptId)
  const { attemptDetails, setAttemptDetails, retryAttempt, attemptPollingError } = useAttemptDetailsRequest(
    puzzleId,
    selectedAttemptId,
    setAttemptSummaries,
  )
  const selectedClueKey = selectedClue
    ? `${selectedAttemptId ?? 'unselected'}:${selectedClue.direction}-${selectedClue.id}`
    : ''
  const answerDraft = answerDrafts[selectedClueKey] ?? []
  const hasAnswerDraft = answerDraft.some(Boolean)
  const selectedAttempt = getSelectedAttempt(attemptSummaries, selectedAttemptId)
  const selectedAttemptNumber = getSelectedAttemptNumber(attemptSummaries, selectedAttempt)
  const loadedAttempt = getLoadedAttempt(attemptDetails, selectedAttemptId)
  const savedAnswers = loadedAttempt?.answers ?? []
  const selectedSavedAnswer = getSelectedSavedAnswer(selectedClue, savedAnswers)
  const puzzle = getPuzzleFromState(state)
  const selectedWord = getSelectedWord(puzzle, selectedClue)
  const answerLength = getAnswerLength(selectedClue, selectedWord)
  const draftAnswers = getPuzzleDraftAnswers(puzzle, selectedAttemptId, answerDrafts, savedAnswers)
  const displayedSavedAnswers = savedAnswers.filter((answer) => !draftAnswers.some((draft) => draft.id === answer.id))
  const selectedCrossingCharacters = getSelectedCrossingCharacters(
    puzzle,
    selectedClue,
    displayedSavedAnswers,
    draftAnswers,
  )
  const displayedCharacters = getDisplayedAnswerCharacters(
    answerLength,
    selectedWord,
    selectedCrossingCharacters,
    answerDraft,
    selectedSavedAnswer,
  )
  const displayedAnswer = displayedCharacters.join('')
  const answerStatus = getAnswerStatus(hasAnswerDraft, selectedSavedAnswer)
  const candidateAnswers = usePuzzleCandidateAnswers(
    puzzleId,
    selectedAttemptId,
    selectedClue,
    Boolean(loadedAttempt),
  )

  const {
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
  } = usePuzzlePageActions({
    puzzleId,
    selectedAttemptId,
    selectedAttemptSolving: Boolean(selectedAttempt?.solving || loadedAttempt?.solving),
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
  })
  const attemptSolving = Boolean(selectedAttempt?.solving || loadedAttempt?.solving)
  const attemptLocked = attemptSolving || startingAutomaticAnswers

  const updateAnswerDraft = (index: number, value: string) => {
    if (attemptLocked) return
    setAnswerError('')
    setAnswerDrafts((drafts) => updateDraftAnswers(drafts, selectedClueKey, answerLength, index, value))
  }

  const clearAnswerDraft = () => {
    if (attemptLocked) return
    setAnswerError('')
    setAnswerDrafts((drafts) => {
      const updatedDrafts = { ...drafts }
      delete updatedDrafts[selectedClueKey]
      return updatedDrafts
    })
  }

  const selectCandidateAnswer = (answer: PuzzleCandidateAnswer) => {
    if (loadedAttempt && selectedClue) {
      void submitAnswer(loadedAttempt, selectedClue, answer.value)
    }
  }

  const selectClue = (clue: PuzzleClue) => {
    setSelectedClue(clue)
    setAnswerError('')
  }

  const submitAnswerAction = loadedAttempt && selectedClue
    ? () => void submitAnswer(loadedAttempt, selectedClue)
    : undefined
  const deleteAnswerAction = loadedAttempt && selectedClue && selectedSavedAnswer
    ? () => void deleteAnswer(loadedAttempt, selectedClue)
    : undefined
  const attemptLoadStatus = getAttemptLoadStatus(selectedAttempt, attemptDetails)
  const attemptLoadError = getAttemptLoadError(attemptDetails, selectedAttemptId)

  if (state.status !== 'ready') return <PuzzlePageStatus state={state} onRetry={retry} />

  return (
    <main className="main-content puzzle-page">
      <a className="puzzle-back" href="/"><ArrowLeft size={16} aria-hidden="true" /> Puzzle library</a>
      <PuzzleReadyPage
        puzzle={state.puzzle}
        selectedClue={selectedClue}
        selectedWord={selectedWord}
        selectedSavedAnswer={selectedSavedAnswer}
        selectedAttemptId={selectedAttemptId}
        selectedAttempt={selectedAttempt}
        selectedAttemptNumber={selectedAttemptNumber}
        attemptSummaries={attemptSummaries}
        attemptSummariesState={attemptSummariesState}
        attemptSummariesError={attemptSummariesError}
        attemptHistoryOpen={attemptHistoryOpen}
        creatingAttempt={creatingAttempt}
        attemptLocked={attemptLocked}
        attemptError={attemptError}
        attemptLoadStatus={attemptLoadStatus}
        attemptLoadError={attemptLoadError}
        attemptPollingError={attemptPollingError}
        canAutoSolve={Boolean(loadedAttempt && selectedAttemptId && !attemptLocked)}
        startingAutomaticAnswers={startingAutomaticAnswers}
        attemptSolving={attemptSolving}
        onAutoSolve={() => {
          if (loadedAttempt) void startAutomaticAnswers(loadedAttempt)
        }}
        savedAnswers={savedAnswers}
        displayedSavedAnswers={displayedSavedAnswers}
        draftAnswers={draftAnswers}
        answerStatus={answerStatus}
        displayedCharacters={displayedCharacters}
        crossingCharacters={selectedCrossingCharacters}
        hasAnswerDraft={hasAnswerDraft}
        savingAnswer={savingAnswer}
        deletingAnswer={deletingAnswer}
        answerError={answerError}
        candidateAnswers={candidateAnswers.answers}
        candidateLoading={candidateAnswers.loading}
        candidateError={candidateAnswers.error}
        focusKey={`${selectedClueKey}:${loadedAttempt?.id ?? ''}`}
        canSubmit={canSubmitAnswer(Boolean(submitAnswerAction), displayedCharacters)}
        onToggleHistory={() => setAttemptHistoryOpen((open) => !open)}
        onCreateAttempt={() => void createAttempt()}
        onSelectAttempt={selectAttempt}
        onRetryAttempt={retryAttempt}
        onChangeAnswer={updateAnswerDraft}
        onClearAnswer={clearAnswerDraft}
        onSubmitAnswer={() => submitAnswerAction?.()}
        onDeleteAnswer={() => deleteAnswerAction?.()}
        onLoadCandidates={() => void candidateAnswers.load()}
        onSelectCandidate={selectCandidateAnswer}
        onSelectClue={selectClue}
      />
    </main>
  )
}