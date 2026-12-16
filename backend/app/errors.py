"""Erros de negócio: a mensagem aparece para a pessoa, em português."""

from fastapi import HTTPException


def bad_request(message: str) -> HTTPException:
    return HTTPException(400, message)


def forbidden(message: str) -> HTTPException:
    return HTTPException(403, message)


def not_found(message: str = "Não encontrado.") -> HTTPException:
    return HTTPException(404, message)


def check(problem: str | None) -> None:
    """Interrompe com a mensagem quando a regra devolve um problema."""
    if problem:
        raise bad_request(problem)
