from datetime import date

import pytest

from app.models import Category, User
from app.rules.people import password_problem, resolve_people_import
from app.rules.text import InvalidDate, clean, parse_date, parse_hours
from app.rules.trainings import map_category, resolve_trainings_import, summarize_progress

CATEGORIES = [
    Category(id=1, key="tecnicos", name="Treinamentos Técnicos e Comportamentais", short="Técnicos e Comportamentais",
             min_hours=10, max_hours=80),
    Category(id=2, key="ingles", name="Aulas de Inglês", short="Inglês", min_hours=10, max_hours=80),
    Category(id=3, key="negocio", name="Treinamentos das regras de negócio", short="Regra de negócio",
             min_hours=None, max_hours=15),
    Category(id=4, key="eventos", name="Eventos Corporativos e Processos Marlabs", short="Eventos e Processos",
             min_hours=5, max_hours=15),
]  # fmt: skip


def person(id, name, email, role="employee", active=True, **extra):
    fields = {"job_title": None, "manager": None, "team": None} | extra
    return User(id=id, name=name, email=email, role=role, active=active, **fields)


# ---------- leitura de valores ----------
@pytest.mark.parametrize(
    ("given", "expected"),
    [(1.5, 1.5), ("1,5", 1.5), ("1.5", 1.5), ("8 horas", 8), (2.345, 2.35), ("1.000,00", 1000)]
    + [(v, None) for v in (0, "-2", "", None, "abc", 1001, "1.234,5", True, float("nan"), float("inf"))],
)
def test_parse_hours(given, expected):
    assert parse_hours(given) == expected


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        (46109, date(2026, 3, 28)),  # número serial do Excel
        (46109.75, date(2026, 3, 28)),  # com hora do dia
        ("28/03/2026", date(2026, 3, 28)),
        ("28/3/26", date(2026, 3, 28)),
        ("2026-03-28", date(2026, 3, 28)),
        ("2026-03-28T10:00:00", date(2026, 3, 28)),
        ("", None),
        (None, None),
    ],
)
def test_parse_date(given, expected):
    assert parse_date(given) == expected


@pytest.mark.parametrize("given", ["31/02/2026", "ontem", "28/03/202", "13/13/2026", 12345, "0026-01-01"])
def test_parse_date_invalid(given):
    with pytest.raises(InvalidDate):
        parse_date(given)


def test_clean_removes_csv_protection():
    assert clean("  '=SOMA(1)  ") == "=SOMA(1)"
    assert clean("Joana  d'Arc") == "Joana d'Arc"


# ---------- pontuação ----------
def test_hours_above_maximum_do_not_count():
    progress = summarize_progress(CATEGORIES, {(1, "approved"): 90, (4, "approved"): 2, (2, "pending"): 7}, 100)
    tecnicos, _, negocio, eventos = progress["categories"]
    assert (tecnicos["status"], tecnicos["counted"], tecnicos["excess"]) == ("max", 80, 10)
    assert negocio["status"] == "ok"  # sem mínimo
    assert (eventos["status"], eventos["missing"]) == ("below", 3)
    totals = progress["totals"]
    assert (totals["counted"], totals["approved"], totals["pending"]) == (82, 92, 7)
    assert (totals["goal_pct"], totals["missing_to_goal"], totals["met_goal"]) == (82, 18, False)


def test_goal_needs_every_minimum():
    hours = {(1, "approved"): 80, (2, "approved"): 30}
    without_events = summarize_progress(CATEGORIES, hours, 100)["totals"]
    assert without_events["counted"] == 110
    assert without_events["mins_missing"] == ["Eventos e Processos"]
    assert not without_events["met_goal"]
    assert summarize_progress(CATEGORIES, hours | {(4, "approved"): 5}, 100)["totals"]["met_goal"]


# ---------- senhas ----------
@pytest.mark.parametrize("password", ["curta1", "somenteletras", "1234567890", "a1" * 101])
def test_weak_passwords(password):
    assert password_problem(password)


def test_good_password():
    assert password_problem("acentuação9") is None


# ---------- categorias da planilha ----------
@pytest.mark.parametrize(
    ("text", "key", "adjusted"),
    [
        ("Aulas de Inglês", "ingles", False),
        ("TREINAMENTOS TECNICOS", "tecnicos", False),
        ("Treinamentos Comportamentais", "tecnicos", True),
        ("Treinamentos dos processos da Marlabs", "eventos", True),
        ("Eventos Corporativos", "eventos", False),
    ],
)
def test_map_category(text, key, adjusted):
    category, was_adjusted = map_category(text, CATEGORIES)
    assert (category.key, was_adjusted) == (key, adjusted)


def test_trainings_import_statuses():
    users = [
        person(1, "Ana Souza", "ana@x.com"),
        person(2, "Otávio Reis", "otavio@x.com", active=False),
        person(3, "Admin", "admin@x.com", role="admin"),
    ]
    base = {"email": "ana@x.com", "category": "Inglês", "course": "Curso", "hours": "2", "date": "10/05/2026"}
    rows = [
        base,
        base | {"course": " CURSO "},
        base | {"course": "Outro", "category": "Comportamentais"},
        base | {"course": "Antigo"},
        base | {"email": "otavio@x.com"},
        base | {"email": "", "employee": "ana souza", "course": "Pelo nome"},
        base | {"email": "admin@x.com"},
        {"category": "xyz", "hours": "muitas", "date": "99/99/2026"},
        base | {"course": "Sem data", "date": ""},
    ]
    existing = {(1, "antigo", date(2026, 5, 10))}
    rows = [r | {"line": i} for i, r in enumerate(rows, 2)]
    result = resolve_trainings_import(rows, users, CATEGORIES, existing)
    # o admin é funcionário
    statuses = ["ok", "duplicate", "adjusted", "duplicate", "error", "ok", "ok", "error", "error"]
    assert [r["status"] for r in result] == statuses
    assert result[4]["message"] == "Funcionário desativado: Otávio Reis"
    assert result[7]["message"].count(" · ") == 4
    assert result[8]["message"] == "Data de conclusão não informada"


# ---------- planilha de funcionários ----------
def test_people_import():
    me = person(1, "Carla", "carla@x.com", role="manager")
    users = [
        me,
        person(2, "Bruno Lima", "bruno@x.com", job_title="Analista"),
        person(3, "Sai Daqui", "sai@x.com"),
        person(4, "Volta Sempre", "volta@x.com", active=False),
        person(5, "Troca Email", "antigo@x.com"),
        person(9, "Admin", "admin@x.com", role="admin"),
    ]
    rows = [
        {"name": "Bruno Lima", "email": "BRUNO@x.com", "job_title": ""},
        {"name": "Volta Sempre", "email": "volta@x.com"},
        {"name": "Troca  email", "email": "novo@x.com"},
        {"name": "Gente Nova", "email": "nova@x.com", "job_title": "QA"},
        {"name": "Repetida", "email": "nova@x.com"},
        {"name": "Admin", "email": "admin@x.com"},
    ]
    result = resolve_people_import([r | {"line": i} for i, r in enumerate(rows, 2)], users, me)
    statuses = ["updated", "reactivated", "updated", "new", "error", "unchanged"]  # o admin é funcionário
    assert [r["status"] for r in result["rows"]] == statuses
    assert result["rows"][0]["changes"] == [{"field": "job_title", "label": "Cargo", "from": "Analista", "to": None}]
    assert {c["field"]: c["to"] for c in result["rows"][2]["changes"]}["email"] == "novo@x.com"
    assert [u["name"] for u in result["deactivate"]] == ["Sai Daqui"]
    assert result["self_missing"]


def test_admin_missing_from_sheet_is_not_deactivated():
    me = person(1, "Carla", "carla@x.com", role="manager")
    users = [me, person(9, "Admin", "admin@x.com", role="admin"), person(2, "Bruno", "bruno@x.com")]
    rows = [{"line": 2, "name": "Carla", "email": "carla@x.com"}]
    result = resolve_people_import(rows, users, me)
    assert [u["name"] for u in result["deactivate"]] == ["Bruno"]


def test_only_the_admin_changes_the_admin_in_the_sheet():
    boss = person(9, "Admin", "admin@x.com", role="admin")
    hr = person(1, "Carla", "carla@x.com", role="manager")
    rows = [{"line": 2, "name": "Admin", "email": "admin@x.com", "team": "Diretoria"}]
    by_hr = resolve_people_import(rows, [hr, boss], hr)["rows"][0]
    assert by_hr["status"] == "error" and "Somente o admin geral" in by_hr["message"]
    assert resolve_people_import(rows, [hr, boss], boss)["rows"][0]["status"] == "updated"
    same = [{"line": 2, "name": "Admin", "email": "admin@x.com"}]
    assert resolve_people_import(same, [hr, boss], hr)["rows"][0]["status"] == "unchanged"


def test_person_with_error_in_sheet_is_not_deactivated():
    me = person(1, "Carla", "carla@x.com", role="manager")
    users = [me, person(2, "Bruno Lima", "bruno@x.com")]
    rows = [{"line": 2, "name": "Carla", "email": "carla@x.com"}, {"line": 3, "name": "Bruno Lima", "email": "bruno"}]
    result = resolve_people_import(rows, users, me)
    assert result["rows"][1]["status"] == "error"
    assert result["deactivate"] == []
