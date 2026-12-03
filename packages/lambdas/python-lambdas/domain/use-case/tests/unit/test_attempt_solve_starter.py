from unittest.mock import Mock, call
from uuid import uuid4

import pytest

from crossword_solver_domain_use_case.attempt_solve_starter import AttemptSolveStarter


def test_start_marks_attempt_solving_and_enqueues_it():
    puzzle_id = uuid4()
    attempt_id = uuid4()
    attempt = Mock()
    solving_attempt = Mock()
    updated_attempt = Mock()
    attempt.with_solving.return_value = solving_attempt
    finder = Mock()
    finder.find_by_id.side_effect = [attempt, updated_attempt]
    repository = Mock()
    queue = Mock()

    result = AttemptSolveStarter(finder, repository, queue).start(puzzle_id, attempt_id)

    assert result is updated_attempt
    attempt.with_solving.assert_called_once_with(True)
    repository.save.assert_called_once_with(solving_attempt)
    queue.send.assert_called_once_with(puzzle_id, attempt_id)
    finder.find_by_id.assert_any_call(puzzle_id, attempt_id)


def test_start_restores_previous_attempt_state_if_enqueue_fails():
    puzzle_id = uuid4()
    attempt_id = uuid4()
    attempt = Mock()
    attempt.with_solving.return_value = Mock()
    finder = Mock()
    finder.find_by_id.return_value = attempt
    repository = Mock()
    queue = Mock()
    queue.send.side_effect = RuntimeError("queue unavailable")
    starter = AttemptSolveStarter(finder, repository, queue)

    with pytest.raises(RuntimeError, match="queue unavailable"):
        starter.start(puzzle_id, attempt_id)

    assert repository.save.call_args_list == [
        call(attempt.with_solving.return_value),
        call(attempt),
    ]
