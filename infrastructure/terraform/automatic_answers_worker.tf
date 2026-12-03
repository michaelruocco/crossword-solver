resource "aws_iam_role" "automatic_answers_worker" {
  name = "crossword-solver-${var.environment}-automatic-answers-worker-lambda"

  assume_role_policy = data.aws_iam_policy_document.lambda_assume_role.json
}

resource "aws_iam_role_policy_attachment" "automatic_answers_worker_basic_execution" {
  role       = aws_iam_role.automatic_answers_worker.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

data "aws_iam_policy_document" "automatic_answers_worker" {
  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem"]
    resources = [aws_dynamodb_table.attempts.arn]
  }

  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:ConditionCheckItem"]
    resources = [aws_dynamodb_table.puzzles.arn]
  }

  statement {
    actions   = ["dynamodb:GetItem", "dynamodb:PutItem"]
    resources = [aws_dynamodb_table.candidates.arn]
  }

  statement {
    actions   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
    resources = [aws_sqs_queue.automatic_answers.arn]
  }

  statement {
    actions = ["bedrock:InvokeModel"]
    resources = [
      "arn:aws:bedrock:${var.aws_region}:${data.aws_caller_identity.current.account_id}:inference-profile/eu.anthropic.claude-opus-4-6-v1",
      "arn:aws:bedrock:*::foundation-model/anthropic.claude-opus-4-6-v1",
    ]
  }
}

resource "aws_iam_role_policy" "automatic_answers_worker" {
  name   = "automatic-answers-worker-access"
  role   = aws_iam_role.automatic_answers_worker.id
  policy = data.aws_iam_policy_document.automatic_answers_worker.json
}

resource "aws_lambda_function" "automatic_answers_worker" {
  function_name = "crossword-solver-${var.environment}-automatic-answers-worker"

  role = aws_iam_role.automatic_answers_worker.arn

  runtime = "python3.14"
  handler = "crossword_solver_automatic_answers_worker.automatic_answers_worker_handler.lambda_handler"

  architectures = ["x86_64"]

  filename         = data.archive_file.automatic_answers_worker.output_path
  source_code_hash = data.archive_file.automatic_answers_worker.output_base64sha256

  timeout     = local.automatic_answers_worker_timeout_seconds
  memory_size = 2048

  environment {
    variables = {
      ANSWER_FINDER_MODEL_ID = "eu.anthropic.claude-opus-4-6-v1"
      ATTEMPTS_TABLE_NAME    = aws_dynamodb_table.attempts.name
      CANDIDATES_TABLE_NAME  = aws_dynamodb_table.candidates.name
      PUZZLES_TABLE_NAME     = aws_dynamodb_table.puzzles.name
    }
  }
}

resource "aws_lambda_event_source_mapping" "automatic_answers_worker" {
  event_source_arn = aws_sqs_queue.automatic_answers.arn
  function_name    = aws_lambda_function.automatic_answers_worker.arn

  batch_size = 1
}
