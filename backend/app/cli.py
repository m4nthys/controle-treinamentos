"""Tarefas de administração: python -m app.cli <comando>

migrate                      cria ou atualiza as tabelas (pode rodar sempre; uma instância por vez)
admin [--email E]            cria o admin geral, ou gera nova senha provisória para ele
sample-data [--reset]        carrega os dados de exemplo (só em base vazia ou já de exemplo)
"""

import argparse
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import select

from .database import new_session
from .models import User
from .rules.text import clean_email, valid_email
from .sample_data import NotSampleDatabase, load_sample
from .security import clear_failures, end_all_sessions, hash_password, provisional_password
from .storage import get_storage

ROOT = Path(__file__).resolve().parent.parent


def migrate() -> None:
    config = Config()
    config.set_main_option("script_location", str(ROOT / "migrations"))
    command.upgrade(config, "head")


def admin(email: str | None) -> None:
    password = provisional_password()
    with new_session() as db:
        user = db.scalar(select(User).where(User.role == "admin"))
        if not user:
            if not email or not valid_email(clean_email(email)):
                sys.exit("Ainda não há admin geral. Informe o e-mail: python -m app.cli admin --email nome@empresa.com")
            # o admin é um funcionário: se o e-mail já veio pela planilha do RH, a mesma conta passa a ser admin
            user = db.scalar(select(User).where(User.email == clean_email(email)))
            if user:
                user.role, user.active, user.deactivated_at = "admin", True, None
            else:
                user = User(name="Admin geral", email=clean_email(email), role="admin")
                db.add(user)
        elif email and clean_email(email) != user.email:
            sys.exit(f"O admin geral já existe ({user.email}). Rode sem --email para gerar uma nova senha.")
        user.password_hash, user.must_change = hash_password(password, random=True), True
        db.flush()
        end_all_sessions(db, [user.id])
        clear_failures(db, [user.email])
        db.commit()
        print(f"Admin geral: {user.email}\nSenha provisória (trocada no 1º acesso): {password}")


def sample_data(reset: bool) -> None:
    with new_session() as db:
        try:
            loaded = load_sample(db, get_storage(), reset=reset)
        except NotSampleDatabase as e:
            sys.exit(str(e))
    print("Dados de exemplo carregados." if loaded else "A base já tem dados. Nada foi alterado.")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("migrate")
    commands.add_parser("admin").add_argument("--email")
    commands.add_parser("sample-data").add_argument("--reset", action="store_true")
    args = parser.parse_args()
    if args.command == "migrate":
        migrate()
    elif args.command == "admin":
        admin(args.email)
    else:
        sample_data(args.reset)


if __name__ == "__main__":
    main()
