"""Limpeza e leitura de valores digitados ou vindos de planilhas."""

import re
import unicodedata
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal


def norm(value: object) -> str:
    """Texto para comparação: sem acento, em minúsculas e com espaços simples."""
    text = unicodedata.normalize("NFD", str(value if value is not None else ""))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return " ".join(text.lower().split())


MAX_EMAIL = 160


def clean(value: object, limit: int = 160) -> str:
    # o PostgreSQL não aceita o caractere nulo em texto
    text = " ".join(str(value if value is not None else "").replace("\x00", "").split())
    # o apóstrofo inicial é o que a exportação .csv põe antes de =, +, - e @
    text = re.sub(r"^'(?=[=+\-@])", "", text)
    return text[:limit].rstrip()


def clean_long(value: str, limit: int = 2000) -> str:
    """Texto de várias linhas: mantém as quebras, contadas como um caractere, como na tela."""
    return value.replace("\x00", "").replace("\r\n", "\n").strip()[:limit]


def clean_email(value: object) -> str:
    # guarda um caractere além do máximo para valid_email recusar, em vez de cortar o endereço
    return clean(value, 1000).lower()[: MAX_EMAIL + 1]


def valid_email(value: str) -> bool:
    return len(value) <= MAX_EMAIL and re.fullmatch(r"[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+", value) is not None


def parse_number(value: object) -> float | None:
    """Aceita número, "1,5", "1.5", "1.234,5" e texto em volta ("8 horas")."""
    if isinstance(value, bool) or value is None:
        return None
    if not isinstance(value, int | float):
        text = re.sub(r"[^\d,.\-]", "", str(value))
        if "," in text:
            text = text.replace(".", "").replace(",", ".", 1)
        match = re.match(r"-?\d+(\.\d+)?", text)
        if not match:
            return None
        value = match.group()
    number = Decimal(str(value))
    # números enormes estouram o arredondamento e as colunas do banco
    if not number.is_finite() or abs(number) >= 10**9:
        return None
    return float(number.quantize(Decimal("0.01"), ROUND_HALF_UP))


def parse_hours(value: object) -> float | None:
    hours = parse_number(value)
    return hours if hours is not None and 0 < hours <= 1000 else None


class InvalidDate(ValueError):
    pass


def parse_date(value: object) -> date | None:
    """Aceita número serial do Excel, dd/mm/aaaa, dd/mm/aa e aaaa-mm-dd. Vazio vira None."""
    text = str(value if value is not None else "").strip()
    if not text:
        return None
    error = InvalidDate(f'Data inválida: "{text}"')
    try:
        if re.fullmatch(r"\d{5}(\.\d+)?", text):
            result = date(1899, 12, 30) + timedelta(days=int(float(text)))
        elif m := re.match(r"(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)", text):
            result = date(int(m[1]), int(m[2]), int(m[3]))
        elif m := re.match(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)", text):
            year = int(m[3]) + (2000 if len(m[3]) == 2 else 0)
            result = date(year, int(m[2]), int(m[1]))
        else:
            raise error
    except ValueError, OverflowError:
        raise error from None
    if not 1990 <= result.year <= 2100:
        raise error
    return result


def format_number(value: float) -> str:
    return f"{value:g}".replace(".", ",")
