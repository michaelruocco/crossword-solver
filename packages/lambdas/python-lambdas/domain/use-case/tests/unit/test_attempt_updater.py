from unittest.mock import Mock
from uuid import uuid4

import pytest

from crossword_solver_domain_use_case.attempt_updater import AttemptUpdater


def test_save_answer_saves_and_returns_the_updated_attempt():
    puzzle_id = uuid4()
    attempt_id = uuid4()
    answer = Mock()
    attempt = Mock()
    updated_attempt = Mock()
    attempt.save_answer.return_value = updated_attempt
    finder = Mock()
    finder.find_by_id.return_value = attempt
    repository = Mock()

    result = AttemptUpdater(finder, repository).save_answer(puzzle_id, attempt_id, answer)

    assert result is updated_attempt
    finder.find_by_id.assert_called_once_with(puzzle_id, attempt_id)
    attempt.save_answer.assert_called_once_with(answer)
    repository.save.assert_called_once_with(updated_attempt)


@pytest.mark.parametrize(
    ("method_name", "solving"),
    [
        ("record_solve_start", True),
        ("record_solve_end", False),
    ],
)
def test_record_solve_state_saves_and_returns_updated_attempt(method_name, solving):
    puzzle_id = uuid4()
    attempt_id = uuid4()
    attempt = Mock()
    updated_attempt = Mock()
    attempt.with_solving.return_value = updated_attempt
    finder = Mock()
    finder.find_by_id.return_value = attempt
    repository = Mock()
    updater = AttemptUpdater(finder, repository)

    result = getattr(updater, method_name)(puzzle_id, attempt_id)

    assert result is updated_attempt
    finder.find_by_id.assert_called_once_with(puzzle_id, attempt_id)
    attempt.with_solving.assert_called_once_with(solving)
    repository.save.assert_called_once_with(updated_attempt)
