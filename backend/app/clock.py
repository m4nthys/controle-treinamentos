from datetime import UTC, date, datetime

from .config import get_settings


def now() -> datetime:
    return datetime.now(UTC)


def today() -> date:
    """Data de hoje no fuso da empresa: é ela que define o ciclo (ano) de um envio."""
    return company_date(now())


def company_date(moment: datetime) -> date:
    return moment.astimezone(get_settings().tz).date()
