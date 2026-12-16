from alembic import context
from sqlalchemy import text

from app.database import LOCK_MIGRATIONS, get_engine
from app.models import Base

with get_engine().connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        # várias instâncias podem subir juntas: uma migra, as outras esperam e não encontram nada a fazer
        connection.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": LOCK_MIGRATIONS})
        context.run_migrations()
