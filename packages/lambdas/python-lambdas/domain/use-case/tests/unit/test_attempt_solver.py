from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

from crossword_solver_domain_entities.answer import Answer
from crossword_solver_domain_entities.attempt import Attempt
from crossword_solver_domain_entities.candidates import Candidates
from crossword_solver_domain_entities.clue import Clue
from crossword_solver_domain_entities.clues import Clues
from crossword_solver_domain_entities.coordinates import Coordinates
from crossword_solver_domain_entities.id import Id
from crossword_solver_domain_entities.puzzle import Puzzle
from crossword_solver_domain_entities.word import Word
from crossword_solver_domain_entities.words import Words

from crossword_solver_domain_use_case.attempt_solver import AttemptSolver


def test_solves_a_single_clue_from_the_only_candidate_even_when_score_is_low():
    clue = Clue(Id.across(1), "Feline", [3])
    answer = Answer(clue.id, "CAT", confidence_score=10)
    puzzle = Puzzle(
        id=uuid4(),
        name="Test puzzle",
        format="",
        hash="",
        clues=Clues([clue]),
        grid=Mock(),
        words=Words([Word(clue.id, 3, Coordinates(0, 0))]),
        created_at=datetime(2026, 11, 28, tzinfo=UTC),
    )
    attempt = Attempt(id=uuid4(), created_at=puzzle.created_at, puzzle=puzzle)
    candidates = Candidates(clue, [answer])
    candidate_loader = Mock()
    candidate_loader.load_candidates.return_value = candidates
    repository = Mock()
    solver = AttemptSolver(candidate_loader, repository)

    result = solver.solve(attempt)

    assert result.answers.find(clue.id) == answer
    assert result.all_clues_answered()
    repository.save.assert_called_once_with(result)
    candidate_loader.load_candidates.assert_called_once()


def test_uses_answers_from_previous_pass_to_build_patterns_for_remaining_clues():
    across_clue = Clue(Id.across(1), "Across", [3])
    down_clue = Clue(Id.down(1), "Down", [3])
    puzzle = Puzzle(
        id=uuid4(),
        name="Test puzzle",
        format="",
        hash="",
        clues=Clues([across_clue, down_clue]),
        grid=Mock(),
        words=Words(
            [
                Word(across_clue.id, 3, Coordinates(0, 0)),
                Word(down_clue.id, 3, Coordinates(1, 0)),
            ]
        ),
        created_at=datetime(2026, 11, 28, tzinfo=UTC),
    )
    attempt = Attempt(id=uuid4(), created_at=puzzle.created_at, puzzle=puzzle)
    candidate_loader = Mock()

    def load_candidates(clue):
        if clue.id == across_clue.id:
            return Candidates(clue, [Answer(across_clue.id, "CAT", confidence_score=100)])
        if clue.pattern == "???":
            return Candidates(clue, [Answer(down_clue.id, "BOX", confidence_score=100)])
        return Candidates(clue, [Answer(down_clue.id, "ANT", confidence_score=100)])

    candidate_loader.load_candidates.side_effect = load_candidates
    repository = Mock()
    result = AttemptSolver(candidate_loader, repository).solve(attempt)

    assert result.answers.find(across_clue.id) == Answer(across_clue.id, "CAT", confidence_score=100)
    assert result.answers.find(down_clue.id) == Answer(down_clue.id, "ANT", confidence_score=100)
    assert result.all_clues_answered()
    assert candidate_loader.load_candidates.call_count == 3
