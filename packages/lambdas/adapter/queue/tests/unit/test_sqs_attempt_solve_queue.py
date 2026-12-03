import json
from unittest.mock import Mock
from uuid import uuid4

from crossword_solver_adapter_queue.sqs_attempt_solve_queue import SqsAttemptSolveQueue


def test_send_puts_puzzle_and_attempt_ids_on_queue():
    client = Mock()
    puzzle_id = uuid4()
    attempt_id = uuid4()
    queue = SqsAttemptSolveQueue("queue-url", client=client)

    queue.send(puzzle_id, attempt_id)

    call = client.send_message.call_args.kwargs
    assert call["QueueUrl"] == "queue-url"
    assert json.loads(call["MessageBody"]) == {
        "puzzleId": str(puzzle_id),
        "attemptId": str(attempt_id),
    }
