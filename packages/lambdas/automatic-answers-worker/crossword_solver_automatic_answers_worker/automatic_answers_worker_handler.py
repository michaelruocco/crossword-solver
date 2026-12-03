import os
from uuid import UUID

from aws_lambda_powertools import Logger, Metrics, Tracer
from aws_lambda_powertools.logging.utils import copy_config_to_registered_loggers
from aws_lambda_powertools.metrics import MetricUnit
from aws_lambda_powertools.utilities.parser import envelopes, event_parser
from aws_lambda_powertools.utilities.typing import LambdaContext
from crossword_solver_adapter_answer_finder.bedrock_answer_finder import BedrockAnswerFinder
from crossword_solver_adapter_repository.dynamo_attempt_repository import DynamoAttemptRepository
from crossword_solver_adapter_repository.dynamo_candidate_repository import DynamoCandidateRepository
from crossword_solver_adapter_repository.dynamo_puzzle_repository import DynamoPuzzleRepository
from crossword_solver_adapter_repository.dynamodb_resource import create_dynamodb_resource
from crossword_solver_domain_use_case.attempt_finder import AttemptFinder
from crossword_solver_domain_use_case.attempt_solver import AttemptSolver
from crossword_solver_domain_use_case.attempt_updater import AttemptUpdater
from crossword_solver_domain_use_case.candidate_loader import CandidateLoader
from pydantic import BaseModel, Field

logger: Logger = Logger(service="AutomaticAnswers")
metrics: Metrics = Metrics(namespace="AutomaticAnswers", service="AutomaticAnswers")
tracer: Tracer = Tracer(service="AutomaticAnswers")

copy_config_to_registered_loggers(
    source_logger=logger,
    include={"crossword_solver_domain_use_case", "crossword_solver_adapter_answer_finder"},
)

dynamodb = create_dynamodb_resource()
puzzle_repository = DynamoPuzzleRepository(os.environ["PUZZLES_TABLE_NAME"], dynamodb=dynamodb)
attempt_repository = DynamoAttemptRepository(
    os.environ["ATTEMPTS_TABLE_NAME"],
    os.environ["PUZZLES_TABLE_NAME"],
    puzzle_repository,
    dynamodb=dynamodb,
)
attempt_finder = AttemptFinder(attempt_repository)
candidate_loader = CandidateLoader(
    BedrockAnswerFinder(model_id=os.environ.get("ANSWER_FINDER_MODEL_ID")),
    DynamoCandidateRepository(os.environ["CANDIDATES_TABLE_NAME"], dynamodb=dynamodb),
)
attempt_solver = AttemptSolver(candidate_loader=candidate_loader, repository=attempt_repository)
attempt_updater = AttemptUpdater(attempt_finder, attempt_repository)


class AutomaticAnswersMessage(BaseModel):
    puzzle_id: UUID = Field(alias="puzzleId")
    attempt_id: UUID = Field(alias="attemptId")


@tracer.capture_lambda_handler
@logger.inject_lambda_context
@metrics.log_metrics(capture_cold_start_metric=True)
@event_parser(model=AutomaticAnswersMessage, envelope=envelopes.SqsEnvelope)
def lambda_handler(event: list[AutomaticAnswersMessage], context: LambdaContext) -> None:
    metrics.add_metric(name="InvocationCount", unit=MetricUnit.Count, value=1)

    for message in event:
        logger.info(
            "Solving puzzle attempt",
            extra={"puzzle_id": str(message.puzzle_id), "attempt_id": str(message.attempt_id)},
        )
        attempt_updater.record_solve_start(message.puzzle_id, message.attempt_id)
        try:
            attempt = attempt_finder.find_by_id(message.puzzle_id, message.attempt_id)
            solved_attempt = attempt_solver.solve(attempt)
            logger.info("Solve attempt ended", extra={"answer_count": solved_attempt.answer_count})
        finally:
            attempt_updater.record_solve_end(message.puzzle_id, message.attempt_id)
