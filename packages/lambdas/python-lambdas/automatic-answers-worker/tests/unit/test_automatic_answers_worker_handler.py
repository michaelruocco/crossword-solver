import json
from unittest.mock import patch
from uuid import uuid4

from crossword_solver_automatic_answers_worker import automatic_answers_worker_handler


def test_handler_solves_each_queued_attempt_and_records_solving_state(build_sqs_event, lambda_context):
    puzzle_id = uuid4()
    attempt_id = uuid4()
    attempt = object()
    message = json.dumps({"puzzleId": str(puzzle_id), "attemptId": str(attempt_id)})

    with (
        patch.object(automatic_answers_worker_handler, "attempt_updater") as updater,
        patch.object(automatic_answers_worker_handler, "attempt_finder") as finder,
        patch.object(automatic_answers_worker_handler, "attempt_solver") as solver,
    ):
        finder.find_by_id.return_value = attempt
        automatic_answers_worker_handler.lambda_handler(build_sqs_event(message), lambda_context)

    updater.record_solve_start.assert_called_once_with(puzzle_id, attempt_id)
    finder.find_by_id.assert_called_once_with(puzzle_id, attempt_id)
    solver.solve.assert_called_once_with(attempt)
    updater.record_solve_end.assert_called_once_with(puzzle_id, attempt_id)


def test_handler_records_solve_end_when_solver_fails(build_sqs_event, lambda_context):
    puzzle_id = uuid4()
    attempt_id = uuid4()
    message = json.dumps({"puzzleId": str(puzzle_id), "attemptId": str(attempt_id)})

    with (
        patch.object(automatic_answers_worker_handler, "attempt_updater") as updater,
        patch.object(automatic_answers_worker_handler, "attempt_finder") as finder,
        patch.object(automatic_answers_worker_handler, "attempt_solver") as solver,
    ):
        finder.find_by_id.return_value = object()
        solver.solve.side_effect = RuntimeError("solver failed")

        try:
            automatic_answers_worker_handler.lambda_handler(build_sqs_event(message), lambda_context)
        except RuntimeError as error:
            assert str(error) == "solver failed"
        else:
            raise AssertionError("Expected solver failure")

    updater.record_solve_end.assert_called_once_with(puzzle_id, attempt_id)
