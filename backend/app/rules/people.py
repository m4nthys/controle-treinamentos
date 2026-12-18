"""Regras de pessoas e acesso: perfis, senhas e importação da planilha de funcionários.

O perfil fica no cadastro; não há escolha de perfil ao entrar.
  employee: só a própria área
  manager:  a própria área + telas de gestão do RH
  admin:    funcionário que faz tudo o que o gestor do RH faz, e mais: define quem é gestor e edita, desativa e
            gera senha para os gestores. A conta do admin só é editada por ele mesmo (o RH não mexe nela).
Todos enviam certificados, e quem é gestor do RH ou admin aprova (inclusive os próprios envios).

As funções *_problem devolvem a mensagem do que impede a ação, ou None quando ela é permitida.
"""

import re
from collections import Counter
from collections.abc import Iterable
from typing import Any

from ..models import User
from .text import MAX_EMAIL, clean, clean_email, norm, valid_email

MAX_MANAGERS = 3
MIN_PASSWORD = 8
PERSON_FIELDS = {"name": "Nome", "email": "E-mail", "job_title": "Cargo", "manager": "Gestor", "team": "Time"}
OPTIONAL_FIELDS = ("job_title", "manager", "team")


def is_manager(user: User) -> bool:
    return user.role in ("manager", "admin")


def counts_for_company(user: User) -> bool:
    """Quem entra nos resultados da empresa: funcionários ativos (gestores do RH e admin geral inclusive)."""
    return user.active


# ---------- Senhas e permissões ----------
def password_problem(password: str) -> str | None:
    if len(password) < MIN_PASSWORD:
        return f"A senha precisa ter pelo menos {MIN_PASSWORD} caracteres."
    if len(password) > 200:
        return "Senha muito longa."
    if not re.search(r"[^\W\d_]", password) or not re.search(r"\d", password):
        return "A senha precisa ter letras e números."
    return None


def reset_password_problem(me: User, target: User) -> str | None:
    """Gerar senha nova equivale a poder entrar como a pessoa: gestor só faz isso para funcionários."""
    if target.role == "admin":
        return "A senha do admin geral não é redefinida por esta tela."
    if target.role == "manager" and me.role != "admin":
        return "Somente o admin geral pode gerar nova senha para um gestor do RH."
    if not target.active:
        return "Reative o funcionário antes de gerar uma nova senha."
    return None


def role_problem(me: User, target: User | None, role: str, users: Iterable[User]) -> str | None:
    if role == (target.role if target else "employee"):
        return None
    if target and target.role == "admin":
        return "O perfil do admin geral não pode ser alterado."
    if role not in ("employee", "manager"):
        return "Perfil de acesso inválido."
    if me.role != "admin":
        return "Somente o admin geral pode alterar o perfil de acesso."
    if role == "manager" and target and not target.active:
        return "Reative o funcionário antes de torná-lo gestor do RH."
    if role == "manager" and sum(u.role == "manager" and u.active for u in users) >= MAX_MANAGERS:
        return f'Já existem {MAX_MANAGERS} gestores do RH. Volte um deles para "Funcionário" antes de definir outro.'
    return None


def admin_account_problem(me: User, target: User) -> str | None:
    """A conta do admin geral é protegida: o gestor do RH não edita, desativa nem reativa."""
    if target.role == "admin" and me.role != "admin":
        return "Somente o admin geral altera a conta do admin geral."
    return None


def deactivate_problem(me: User, target: User) -> str | None:
    if target.role == "admin":
        return "A conta de admin geral não pode ser desativada."
    if target.id == me.id:
        return "Você não pode desativar o seu próprio usuário."
    return None


# ---------- Cadastro manual ----------
def clean_person(data: dict[str, Any]) -> dict[str, Any]:
    return {"name": clean(data["name"]), "email": clean_email(data["email"])} | {
        f: clean(data.get(f)) or None for f in OPTIONAL_FIELDS
    }


def person_problem(person: dict[str, Any], users: Iterable[User], own_id: int | None = None) -> str | None:
    if not person["name"]:
        return "Informe o nome do funcionário."
    if len(person["email"]) > MAX_EMAIL:
        return f"E-mail muito longo (máx. {MAX_EMAIL} caracteres)."
    if not valid_email(person["email"]):
        return "Informe um e-mail válido."
    other = next((u for u in users if u.id != own_id and u.email == person["email"]), None)
    if other:
        return f"E-mail já cadastrado para {other.name}{'' if other.active else ' (desativado)'}."
    return None


# ---------- Importação da planilha de funcionários ----------
def resolve_people_import(rows: list[dict[str, Any]], users: list[User], me: User) -> dict[str, Any]:
    """Confere a planilha, que é a lista COMPLETA de funcionários.

    Quem está nela fica ativo e com os dados dela; quem está ativo no sistema e não aparece foi desligado.
    rows: [{line, name, email, job_title?, manager?, team?}]. Uma coluna que não existe na planilha não vem
    na linha e não altera o cadastro; célula vazia limpa o campo.
    """
    by_email = {u.email: u for u in users}
    sheet_emails = {clean_email(r.get("email")) for r in rows}
    name_count = Counter(norm(r.get("name")) for r in rows)

    def find_by_name(name: str) -> User | None:
        """Troca de e-mail: mesmo nome, sem ambiguidade, e o e-mail antigo sumiu da planilha."""
        key = norm(name)
        if not key or name_count[key] != 1:
            return None
        same = [u for u in users if counts_for_company(u) and norm(u.name) == key and u.email not in sheet_emails]
        return same[0] if len(same) == 1 else None

    present: set[int] = set()  # quem aparece na planilha, mesmo em linha com erro
    line_of: dict[str, int] = {}
    out = []
    for row in rows:
        person = {"line": row["line"], "name": clean(row.get("name")), "email": clean_email(row.get("email"))}
        person |= {f: clean(row[f]) or None for f in OPTIONAL_FIELDS if f in row}
        email = person["email"]
        user = by_email.get(email) or find_by_name(person["name"])
        if user:
            present.add(user.id)

        errors = []
        if not person["name"]:
            errors.append("Nome não informado")
        if not email:
            errors.append("E-mail não informado")
        elif len(email) > MAX_EMAIL:
            errors.append(f"E-mail muito longo (máx. {MAX_EMAIL} caracteres)")
        elif not valid_email(email):
            errors.append(f"E-mail inválido: {email}")
        elif email in line_of:
            errors.append(f"E-mail repetido (já está na linha {line_of[email]})")
        if errors:
            out.append(person | {"status": "error", "message": " · ".join(errors), "changes": []})
            continue
        line_of[email] = row["line"]

        if not user:
            out.append(person | {"status": "new", "changes": []})
            continue
        changes = [
            {"field": f, "label": label, "from": getattr(user, f), "to": person[f]}
            for f, label in PERSON_FIELDS.items()
            if f in person and person[f] != getattr(user, f)
        ]
        if changes and (problem := admin_account_problem(me, user)):  # na planilha do RH ele só pode constar igual
            out.append(person | {"status": "error", "message": problem, "changes": []})
            continue
        status = "reactivated" if not user.active else "updated" if changes else "unchanged"
        out.append(person | {"user_id": user.id, "status": status, "changes": changes})

    # o admin geral é funcionário como os outros na planilha, mas sair dela não o desliga nem tira o acesso dele
    missing = [u for u in users if counts_for_company(u) and u.role != "admin" and u.id not in present]
    return {
        "rows": out,
        "deactivate": [
            {f: getattr(u, f) for f in ("id", "name", "email", "job_title", "manager", "team", "role")}
            for u in missing
            if u.id != me.id
        ],
        "self_missing": any(u.id == me.id for u in missing),  # quem importa nunca se desativa
    }


def import_commit_problem(result: dict[str, Any], expect_deactivate: int | None) -> str | None:
    """Conferência final: a quantidade de desligamentos tem de ser a que a pessoa viu na tela."""
    if all(r["status"] == "error" for r in result["rows"]):
        return "Nenhuma linha válida na planilha. Nada foi alterado."
    if expect_deactivate != len(result["deactivate"]):
        return "O cadastro mudou desde a conferência. Envie a planilha novamente para revisar."
    return None
