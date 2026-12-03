from aws_lambda_powertools import Logger, Tracer
from aws_lambda_powertools.utilities.parser import event_parser
from aws_lambda_powertools.utilities.parser.models import APIGatewayProxyEventV2Model
from aws_lambda_powertools.utilities.typing import LambdaContext
from aws_lambda_typing.responses import APIGatewayProxyResponseV2
from crossword_solver_adapter_api.api_response import json_response, message_response
from crossword_solver_adapter_api.path_parameters import attempt_answer_path_ids

from ..attempt_answer_error_handler import attempt_answer_error_response
from ..automatic_answers_dependencies import attempt_converter, attempt_solve_starter

logger: Logger = Logger(service="AutomaticAnswers")
tracer: Tracer = Tracer(service="AutomaticAnswers")


@tracer.capture_lambda_handler
@logger.inject_lambda_context
@event_parser(model=APIGatewayProxyEventV2Model)
def lambda_handler(event: APIGatewayProxyEventV2Model, context: LambdaContext) -> APIGatewayProxyResponseV2:
    logger.info("Received event", extra={"event": event.model_dump()})

    try:
        puzzle_id, attempt_id = attempt_answer_path_ids(event, logger)
    except ValueError as error:
        return message_response(400, str(error))

    try:
        attempt = attempt_solve_starter.start(puzzle_id, attempt_id)
        response = attempt_converter.to_response(attempt)
        return json_response(202, response.model_dump_json(by_alias=True))
    except Exception as error:
        return attempt_answer_error_response(error, logger)
