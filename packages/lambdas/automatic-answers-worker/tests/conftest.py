import os

from crossword_solver_test_utils.fixtures import build_sqs_event, lambda_context  # noqa: F401

os.environ.setdefault("AWS_DEFAULT_REGION", "eu-west-2")
os.environ.setdefault("PUZZLES_TABLE_NAME", "puzzles")
os.environ.setdefault("ATTEMPTS_TABLE_NAME", "attempts")
os.environ.setdefault("CANDIDATES_TABLE_NAME", "candidates")
