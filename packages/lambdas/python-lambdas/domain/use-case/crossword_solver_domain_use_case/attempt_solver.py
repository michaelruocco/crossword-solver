import logging

from crossword_solver_domain_entities.attempt import Attempt

from .attempt_repository import AttemptRepository
from .candidate_loader import CandidateLoader
from .pattern_factory import PatternFactory

logger = logging.getLogger(__name__)


class AttemptSolver:
    MAX_PASSES = 5
    MIN_OVERALL_SCORE = 0.2

    def __init__(
        self,
        candidate_loader: CandidateLoader,
        repository: AttemptRepository,
        pattern_factory: PatternFactory | None = None,
    ):
        self.candidate_loader = candidate_loader
        self.repository = repository
        self.pattern_factory = pattern_factory or PatternFactory()

    def solve(self, attempt: Attempt) -> Attempt:
        pass_attempt = attempt
        passes = 0
        previous_confirmed_answers = -1

        while self._should_continue_solving(pass_attempt, passes, previous_confirmed_answers):
            previous_confirmed_answers = pass_attempt.answer_count
            pass_attempt = self._pass(pass_attempt)
            passes += 1

        return pass_attempt

    def _should_continue_solving(self, attempt: Attempt, passes: int, previous_answer_count: int) -> bool:
        if attempt.all_clues_answered():
            logger.info("Attempt complete, all clues answered")
            return False
        if passes >= self.MAX_PASSES:
            logger.info("Attempt %s surpassed maximum passes of %s", attempt.id, self.MAX_PASSES)
            return False
        more_answers_confirmed = previous_answer_count < attempt.answer_count
        logger.info(
            "Previous pass confirmed answers %s, current pass confirmed answers %s, more clues confirmed %s",
            previous_answer_count,
            attempt.answer_count,
            more_answers_confirmed,
        )
        return more_answers_confirmed

    def _pass(self, attempt: Attempt) -> Attempt:
        clues = self.pattern_factory.add_patterns_to_clues(attempt.puzzle.clues, attempt)
        candidates = sorted(
            (self.candidate_loader.load_candidates(clue) for clue in clues if attempt.answers.find(clue.id) is None),
            key=lambda clue_candidates: clue_candidates.overall_score(),
            reverse=True,
        )

        pass_attempt = attempt
        for clue_candidates in candidates:
            best_answer = clue_candidates.get_best_answer_if_overall_score_greater_than(self.MIN_OVERALL_SCORE)
            if len(candidates) == 1 and best_answer is None:
                best_answer = clue_candidates.best()
            if best_answer is not None and pass_attempt.accepts(best_answer):
                logger.info(
                    "Confirmed answer %s from candidates score %s for candidates %s",
                    best_answer.as_string(),
                    clue_candidates.overall_score(),
                    clue_candidates.as_string(),
                )
                pass_attempt = pass_attempt.save_answer(best_answer)
                self.repository.save(pass_attempt)

        return pass_attempt
