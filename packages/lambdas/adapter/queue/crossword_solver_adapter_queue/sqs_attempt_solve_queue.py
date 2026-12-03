import json
from uuid import UUID

import boto3


class SqsAttemptSolveQueue:
    def __init__(self, queue_url: str, client=None):
        self.queue_url = queue_url
        self.client = client or boto3.client("sqs")

    def send(self, puzzle_id: UUID, attempt_id: UUID) -> None:
        self.client.send_message(
            QueueUrl=self.queue_url,
            MessageBody=json.dumps({"puzzleId": str(puzzle_id), "attemptId": str(attempt_id)}),
        )
