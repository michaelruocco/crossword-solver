from typing import Protocol
from uuid import UUID


class AttemptSolveQueue(Protocol):
    def send(self, puzzle_id: UUID, attempt_id: UUID) -> None: ...
