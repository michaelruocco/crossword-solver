from uuid import UUID

from crossword_solver_domain_entities.answer import Answer
from crossword_solver_domain_entities.attempt import Attempt

from .attempt_finder import AttemptFinder
from .attempt_repository import AttemptRepository


class AttemptUpdater:
    def __init__(self, finder: AttemptFinder, repository: AttemptRepository):
        self.finder = finder
        self.repository = repository

    def save_answer(self, puzzle_id: UUID, attempt_id: UUID, answer: Answer) -> Attempt:
        attempt = self.finder.find_by_id(puzzle_id, attempt_id)
        updated_attempt = attempt.save_answer(answer)
        self.repository.save(updated_attempt)
        return updated_attempt

    def record_solve_start(self, puzzle_id: UUID, attempt_id: UUID) -> Attempt:
        return self._save_solving_state(puzzle_id, attempt_id, True)

    def record_solve_end(self, puzzle_id: UUID, attempt_id: UUID) -> Attempt:
        return self._save_solving_state(puzzle_id, attempt_id, False)

    def _save_solving_state(self, puzzle_id: UUID, attempt_id: UUID, solving: bool) -> Attempt:
        attempt = self.finder.find_by_id(puzzle_id, attempt_id)
        updated_attempt = attempt.with_solving(solving)
        self.repository.save(updated_attempt)
        return updated_attempt
