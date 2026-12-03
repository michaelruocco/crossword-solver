import os

from crossword_solver_adapter_api.attempt_converter import AttemptConverter
from crossword_solver_adapter_queue.sqs_attempt_solve_queue import SqsAttemptSolveQueue
from crossword_solver_adapter_repository.dynamo_attempt_repository import DynamoAttemptRepository
from crossword_solver_adapter_repository.dynamo_puzzle_repository import DynamoPuzzleRepository
from crossword_solver_adapter_repository.dynamodb_resource import create_dynamodb_resource
from crossword_solver_domain_use_case.attempt_finder import AttemptFinder
from crossword_solver_domain_use_case.attempt_solve_starter import AttemptSolveStarter

dynamodb = create_dynamodb_resource()
puzzle_repository = DynamoPuzzleRepository(os.environ["PUZZLES_TABLE_NAME"], dynamodb=dynamodb)
attempt_repository = DynamoAttemptRepository(
    os.environ["ATTEMPTS_TABLE_NAME"],
    os.environ["PUZZLES_TABLE_NAME"],
    puzzle_repository,
    dynamodb=dynamodb,
)
attempt_finder = AttemptFinder(attempt_repository)
attempt_solve_starter = AttemptSolveStarter(
    finder=attempt_finder,
    repository=attempt_repository,
    queue=SqsAttemptSolveQueue(os.environ["AUTOMATIC_ANSWERS_QUEUE_URL"]),
)
attempt_converter = AttemptConverter()
