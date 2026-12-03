from unittest.mock import Mock, patch
from uuid import uuid4

from crossword_solver_domain_use_case.attempt_not_found_error import AttemptNotFoundError
from crossword_solver_test_utils.responses import response_json, response_status

from crossword_solver_puzzle_api.automatic_answers import automatic_answers_handler


def test_handler_starts_solving_and_returns_accepted_attempt(build_event, lambda_context):
    puzzle_id = uuid4()
    attempt_id = uuid4()
    attempt = object()
    response_attempt = Mock()
    response_attempt.model_dump_json.return_value = '{"id":"attempt-id"}'

    with (
        patch.object(automatic_answers_handler, "attempt_solve_starter") as starter,
        patch.object(automatic_answers_handler, "attempt_converter") as converter,
    ):
        starter.start.return_value = attempt
        converter.to_response.return_value = response_attempt
        response = automatic_answers_handler.lambda_handler(
            build_event(None, {"puzzleId": str(puzzle_id), "attemptId": str(attempt_id)}),
            lambda_context,
        )

    starter.start.assert_called_once_with(puzzle_id, attempt_id)
    converter.to_response.assert_called_once_with(attempt)
    assert response_status(response) == 202
    assert response_json(response) == {"id": "attempt-id"}


def test_handler_returns_bad_request_for_invalid_path_ids(build_event, lambda_context):
    response = automatic_answers_handler.lambda_handler(
        build_event(None, {"puzzleId": "invalid", "attemptId": str(uuid4())}),
        lambda_context,
    )

    assert response_status(response) == 400
    assert response_json(response) == {"message": "Invalid puzzle id"}


def test_handler_returns_not_found_when_attempt_does_not_exist(build_event, lambda_context):
    puzzle_id = uuid4()
    attempt_id = uuid4()
    with patch.object(
        automatic_answers_handler.attempt_solve_starter,
        "start",
        side_effect=AttemptNotFoundError(puzzle_id, attempt_id),
    ):
        response = automatic_answers_handler.lambda_handler(
            build_event(None, {"puzzleId": str(puzzle_id), "attemptId": str(attempt_id)}),
            lambda_context,
        )

    assert response_status(response) == 404
    assert response_json(response) == {"message": "Attempt not found"}
