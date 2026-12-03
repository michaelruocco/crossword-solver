from uuid import UUID

from crossword_solver_domain_entities.attempt import Attempt

from .attempt_finder import AttemptFinder
from .attempt_repository import AttemptRepository
from .attempt_solve_queue import AttemptSolveQueue


class AttemptSolveStarter:
    def __init__(
        self,
        finder: AttemptFinder,
        repository: AttemptRepository,
        queue: AttemptSolveQueue,
    ):
        self.finder = finder
        self.repository = repository
        self.queue = queue

    def start(self, puzzle_id: UUID, attempt_id: UUID) -> Attempt:
        attempt = self.finder.find_by_id(puzzle_id, attempt_id)
        solving_attempt = attempt.with_solving(True)
        self.repository.save(solving_attempt)
        try:
            self.queue.send(puzzle_id, attempt_id)
        except Exception:
            self.repository.save(attempt)
            raise
        return self.finder.find_by_id(puzzle_id, attempt_id)
