from concurrent.futures import ThreadPoolExecutor
from datetime import date

import boto3
import pytest
from conftest import PDF
from fastapi.testclient import TestClient
from moto import mock_aws
from sqlalchemy import select

from app import cli
from app.models import Training, User
from app.sample_data import SAMPLE_PASSWORD, NotSampleDatabase, load_sample
from app.storage import S3Storage, get_storage

FORM = {
    "category_id": "1",
    "name": "Curso novo",
    "institution": "Alura",
    "hours": "1,5",
    "completion_date": "2026-05-10",
}


def ok(response):
    assert response.status_code == 200, response.text
    return response.json()


def fails(response, status, message=""):
    assert response.status_code == status, response.text
    assert message in response.json()["detail"]


def user_id(db, email):
    return db.scalar(select(User.id).where(User.email == f"{email}@marlabs.com"))


# ---------- acesso ----------
def test_login_errors_and_block(anonymous):
    def attempt(email, password):
        return anonymous.post("/api/auth/login", json={"email": email, "password": password})

    fails(attempt("ninguem@marlabs.com", "x"), 401, "E-mail ou senha incorretos")
    fails(attempt("otavio.reis@marlabs.com", SAMPLE_PASSWORD), 403, "desativado")
    for _ in range(5):
        fails(attempt("ana.souza@marlabs.com", "errada"), 401)
    fails(attempt("ana.souza@marlabs.com", SAMPLE_PASSWORD), 429)


def test_session_cookie_and_logout(login):
    client = login("ana.souza")
    cookie = client.post("/api/auth/login", json={"email": "ana.souza@marlabs.com", "password": SAMPLE_PASSWORD})
    flags = cookie.headers["set-cookie"].lower()
    assert "httponly" in flags and "samesite=strict" in flags
    assert ok(client.get("/api/me"))["role"] == "employee"
    ok(client.post("/api/auth/logout"))
    fails(client.get("/api/me"), 401)


def test_provisional_password_must_be_changed(login):
    client = login("beatriz.farias")
    assert ok(client.get("/api/me"))["must_change"]
    fails(client.get("/api/trainings"), 403, "senha provisória")
    change = {"current": SAMPLE_PASSWORD, "new": "curta"}
    fails(client.post("/api/auth/password", json=change), 400, "pelo menos 8")
    ok(client.post("/api/auth/password", json=change | {"new": "minhasenha9"}))
    ok(client.get("/api/trainings"))
    login("beatriz.farias", "minhasenha9")


@pytest.mark.parametrize(
    "path",
    ["/users", "/employees", "/overview", "/trainings?scope=all", "/trainings?user_id=11", "/progress?user_id=11"],
)
def test_management_is_restricted(employee, anonymous, path):
    fails(employee.get("/api" + path), 403, "gestores do RH")
    fails(anonymous.get("/api" + path), 401)


def test_every_route_needs_login(app, anonymous):
    open_routes = {"/api/auth/login", "/api/auth/logout", "/api/health", "/api/health/ready"}
    paths = app.openapi()["paths"]
    assert open_routes < set(paths)
    for path, methods in paths.items():
        for method in methods:
            if path not in open_routes:
                url = path.replace("{user_id}", "1").replace("{training_id}", "1").replace("{category_id}", "1")
                status = anonymous.request(method, url, json={} if method in ("post", "put") else None).status_code
                assert status == 401, f"{method} {path}: {status}"


# ---------- envio e aprovação ----------
def test_submit_approve_and_progress(employee, manager):
    before = ok(employee.get("/api/progress?year=2026"))["totals"]["counted"]
    fails(employee.post("/api/trainings", data=FORM), 400, "Anexe o certificado")
    fails(employee.post("/api/trainings", data=FORM | {"hours": "zero"}, files={"file": PDF}), 400, "horas")
    fake = ("virus.pdf", b"<script>alert(1)</script>", "application/pdf")
    fails(employee.post("/api/trainings", data=FORM, files={"file": fake}), 400, "Formato de arquivo")
    new_id = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]

    assert ok(employee.get("/api/me"))["my_pending"] == 2
    assert ok(employee.get("/api/progress?year=2026"))["totals"]["counted"] == before
    fails(employee.post("/api/trainings/approve", json={"ids": [new_id]}), 403)
    assert ok(manager.post("/api/trainings/approve", json={"ids": [new_id]})) == {"approved": 1}
    assert ok(manager.post("/api/trainings/approve", json={"ids": [new_id]})) == {"approved": 0}
    assert ok(employee.get("/api/progress?year=2026"))["totals"]["counted"] == before + 1.5
    fails(employee.delete(f"/api/trainings/{new_id}"), 403, "pendentes")


def test_certificate_access(employee, manager, login):
    new_id = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    url = f"/api/trainings/{new_id}/certificate"
    for client in (employee, manager):
        response = client.get(url)
        assert (response.content, response.headers["content-type"]) == (PDF[1], "application/pdf")
        assert response.headers["x-content-type-options"] == "nosniff"
    fails(login("bruno.lima").get(url), 403)
    key_count = len(list(get_storage().folder.iterdir()))
    ok(employee.delete(f"/api/trainings/{new_id}"))
    assert len(list(get_storage().folder.iterdir())) == key_count - 1
    fails(employee.get(url), 404)


def test_reject_needs_reason(employee, manager):
    new_id = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    fails(manager.post("/api/trainings/reject", json={"ids": [new_id], "reason": "não"}), 400, "justificativa")
    ok(manager.post("/api/trainings/reject", json={"ids": [new_id], "reason": "Certificado ilegível."}))
    item = next(t for t in ok(employee.get("/api/trainings?status=rejected")) if t["id"] == new_id)
    assert item["rejection_reason"] == "Certificado ilegível."


def test_batch_ignores_inactive_and_shares_file(db, manager):
    ids = [user_id(db, u) for u in ("ana.souza", "bruno.lima", "otavio.reis", "admin")]
    form = FORM | {"name": "Lista de presença", "institution": "", "user_ids": [str(i) for i in ids]}
    assert ok(manager.post("/api/trainings/batch", data=form, files={"file": PDF})) == {"created": 3}  # o admin entra
    created = ok(manager.get("/api/trainings?scope=all&q=lista de presen"))
    assert [(t["status"], t["source"], t["has_cert"]) for t in created] == [("approved", "hr", True)] * 3
    ok(manager.delete(f"/api/trainings/{created[0]['id']}"))
    ok(manager.delete(f"/api/trainings/{created[1]['id']}"))
    assert manager.get(f"/api/trainings/{created[2]['id']}/certificate").status_code == 200
    fails(manager.post("/api/trainings/batch", data=FORM), 400, "ao menos um")


def test_filters(manager):
    def find(**params):
        return ok(manager.get("/api/trainings", params={"scope": "all"} | params))

    assert {t["user_name"] for t in find(employee="ANA.SOUZA@")} == {"Ana Souza"}
    assert find(q="%") == []  # o curinga do SQL é tratado como texto
    assert all(t["category_key"] == "ingles" for t in find(category_id=2))
    assert all((t["completion_date"] or t["created_at"]).startswith("2025") for t in find(year=2025))
    assert {t["source"] for t in find(source="hr")} == {"hr"}


def test_pages_cover_the_filtered_list(manager, employee):
    def page(**params):
        return ok(manager.get("/api/trainings/page", params={"scope": "all"} | params))

    for filters in ({}, {"year": 2025}, {"category_id": 1, "status": "approved"}, {"status": "pending"}, {"q": "a"}):
        full = ok(manager.get("/api/trainings", params={"scope": "all"} | filters))
        first = page(**filters)
        pages = [first] + [page(**filters, page=n) for n in range(2, first["pages"] + 1)]
        assert [t for p in pages for t in p["items"]] == full
        assert all(len(p["items"]) == first["page_size"] for p in pages[:-1])
        counted = "pending" if filters.get("status") == "pending" else "approved"
        hours = sum(t["hours"] for t in full if t["status"] == counted)
        assert {p["total"] for p in pages} == {len(full)}
        assert all(p["hours"] == pytest.approx(hours) for p in pages)

    last = page(page=9999)  # além do fim: devolve a última
    assert last["page"] == last["pages"] > 1 and last["items"]
    nothing = page(q="não existe")
    assert (nothing["items"], nothing["total"], nothing["pages"], nothing["hours"]) == ([], 0, 1, 0)
    assert manager.get("/api/trainings/page?page=0").status_code == 422

    fails(employee.get("/api/trainings/page?scope=all"), 403)
    assert {t["user_name"] for t in ok(employee.get("/api/trainings/page"))["items"]} == {"Ana Souza"}


def test_admin_sends_and_reviews_like_a_manager(db, admin, manager, employee):
    """O admin envia como funcionário e faz tudo o que o gestor do RH faz com treinamentos."""
    mine = ok(admin.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    me = ok(admin.get("/api/me"))
    assert me["my_pending"] == 1 and me["approvals"] == ok(manager.get("/api/me"))["approvals"] > 0
    assert ok(manager.post("/api/trainings/approve", json={"ids": [mine]})) == {"approved": 1}  # o RH aprova o dele
    assert ok(admin.get("/api/progress"))["totals"]["counted"] == 1.5

    other = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    assert ok(admin.post("/api/trainings/approve", json={"ids": [other]})) == {"approved": 1}
    own = ok(admin.post("/api/trainings", data=FORM | {"name": "Outro"}, files={"file": PDF}))["id"]
    assert ok(admin.post("/api/trainings/reject", json={"ids": [own], "reason": "Certificado ilegível."})) == {
        "rejected": 1
    }


def test_admin_launches_and_imports_trainings(db, admin):
    ana = user_id(db, "ana.souza")
    assert ok(admin.post("/api/trainings/batch", data=FORM | {"user_ids": [str(ana)]})) == {"created": 1}
    row = {"line": 2, "email": "ana.souza@marlabs.com", "category": "Inglês", "course": "X", "hours": "2"}
    row["date"] = "10/05/2026"
    assert ok(admin.post("/api/trainings/import", json={"rows": [row], "commit": True}))["created"] == 1


def test_manager_approves_their_own_training(manager):
    mine = ok(manager.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    assert ok(manager.post("/api/trainings/approve", json={"ids": [mine]})) == {"approved": 1}
    again = ok(manager.post("/api/trainings", data=FORM | {"name": "Outro"}, files={"file": PDF}))["id"]
    reason = {"ids": [again], "reason": "Certificado ilegível."}
    assert ok(manager.post("/api/trainings/reject", json=reason)) == {"rejected": 1}


def test_admin_is_launch_and_import_target(db, manager):
    admin_id = user_id(db, "admin")
    form = FORM | {"name": "Para todos", "institution": "", "user_ids": [str(admin_id)]}
    assert ok(manager.post("/api/trainings/batch", data=form)) == {"created": 1}
    row = {"line": 2, "email": "admin@marlabs.com", "category": "Inglês", "course": "Importado", "hours": "3"}
    row["date"] = "10/05/2026"
    result = ok(manager.post("/api/trainings/import", json={"rows": [row], "commit": True}))
    assert (result["created"], result["rows"][0]["status"]) == (1, "ok")
    mine = ok(manager.get(f"/api/trainings?scope=all&user_id={admin_id}"))
    assert {t["name"] for t in mine} == {"Para todos", "Importado"}


def test_only_management_sees_who_did_it(db, employee, manager, admin):
    """Quem importou, lançou, aprovou, recusou ou editou fica gravado, mas o funcionário não recebe o nome."""
    ana, carla = user_id(db, "ana.souza"), "Carla Mendes"
    row = {"line": 2, "email": "ana.souza@marlabs.com", "category": "Inglês", "course": "Autoria 1", "hours": "3"}
    row["date"] = "10/05/2026"
    ok(manager.post("/api/trainings/import", json={"rows": [row], "commit": True}))
    ok(manager.post("/api/trainings/batch", data=FORM | {"name": "Autoria 2", "user_ids": [str(ana)]}))
    sent = [
        ok(employee.post("/api/trainings", data=FORM | {"name": f"Autoria {n}"}, files={"file": PDF}))["id"]
        for n in (3, 4)
    ]
    ok(manager.post("/api/trainings/approve", json={"ids": sent[:1]}))
    ok(manager.post("/api/trainings/reject", json={"ids": sent[1:], "reason": "Certificado ilegível."}))
    ok(edit(manager, sent[0], name="Autoria 3", hours="2"))

    def names(client, **params):
        params |= {"q": "Autoria"}
        listed = ok(client.get("/api/trainings", params=params))
        assert ok(client.get("/api/trainings/page", params=params))["items"] == listed
        return {t["name"][-1]: (t["creator_name"], t["reviewer_name"]) for t in listed}

    assert names(employee) == dict.fromkeys("1234", (None, None))
    seen = {"1": (carla, carla), "2": (carla, carla), "3": ("Ana Souza", carla), "4": ("Ana Souza", carla)}
    assert names(manager, scope="all") == names(admin, scope="all") == seen

    url = f"/api/trainings/{sent[0]}/changes"
    [hidden], [full] = ok(employee.get(url)), ok(manager.get(url))
    assert (hidden["author_name"], full["author_name"]) == (None, carla)
    assert hidden["fields"] == full["fields"] and hidden["changed_at"] == full["changed_at"]


def test_too_large_upload(employee):
    big = ("grande.pdf", b"%PDF-" + b"0" * (10 * 1024 * 1024), "application/pdf")
    fails(employee.post("/api/trainings", data=FORM, files={"file": big}), 413, "10 MB")
    huge = ("enorme.pdf", b"%PDF-" + b"0" * (13 * 1024 * 1024), "application/pdf")
    fails(employee.post("/api/trainings", data=FORM, files={"file": huge}), 413, "10 MB")


# ---------- empresa ----------
def test_overview_excludes_inactive_but_counts_admin(manager):
    data = ok(manager.get("/api/overview?year=2026"))
    names = {e["name"] for e in data["employees"]}
    assert {"Ana Souza", "Admin geral"} <= names and "Otávio Reis" not in names
    assert sum(data["monthly"]) == pytest.approx(sum(e["totals"]["approved"] for e in data["employees"]))
    assert data["pending_count"] == ok(manager.get("/api/me"))["approvals"]
    assert 2025 in data["years"] and 2026 in data["years"]


def test_rules_can_be_changed(manager, employee):
    fails(employee.put("/api/settings", json={"annual_goal": 10}), 403)
    assert ok(manager.put("/api/settings", json={"annual_goal": "120,5"}))["annual_goal"] == 120.5
    fails(manager.put("/api/settings", json={"annual_goal": "zero"}), 400)
    fails(manager.put("/api/categories/1", json={"min_hours": 50, "max_hours": 10}), 400, "maior que o máximo")
    category = ok(manager.put("/api/categories/1", json={"min_hours": "", "max_hours": "40"}))
    assert (category["min_hours"], category["max_hours"]) == (None, 40)
    assert ok(employee.get("/api/progress"))["totals"]["goal"] == 120.5


# ---------- funcionários ----------
def test_create_user_and_first_access(manager, login):
    fails(manager.post("/api/users", json={"name": "X", "email": "ANA.souza@marlabs.com"}), 400, "Ana Souza")
    created = ok(manager.post("/api/users", json={"name": "Nova Pessoa", "email": "Nova@marlabs.com", "team": "QA"}))
    assert created["email"] == "nova@marlabs.com"
    assert ok(login("nova", created["password"]).get("/api/me"))["must_change"]


def test_roles_and_passwords(db, manager, admin):
    ana, paulo, renata = (user_id(db, u) for u in ("ana.souza", "paulo.henrique", "renata.dias"))
    people = {u["id"]: u for u in ok(manager.get("/api/users"))}
    assert people[paulo]["reset_password_problem"] and not people[ana]["reset_password_problem"]
    assert "password_hash" not in people[ana]
    fails(manager.post("/api/users/passwords", json={"ids": [ana, paulo]}), 400, "admin geral")

    def set_role(client, person, role):
        return client.put(f"/api/users/{person}", json=people[person] | {"role": role})

    fails(set_role(manager, ana, "manager"), 400, "Somente o admin geral")
    ok(set_role(admin, renata, "employee"))
    assert ok(set_role(admin, ana, "manager"))["role"] == "manager"
    fails(set_role(admin, renata, "admin"), 400, "inválido")
    boss = user_id(db, "admin")
    assert people[boss]["role"] == "admin" and people[boss]["reset_password_problem"]
    fails(set_role(admin, boss, "employee"), 400, "não pode ser alterado")
    assert ok(admin.put(f"/api/users/{boss}", json=people[boss] | {"team": "Diretoria"}))["role"] == "admin"


def test_deactivation_cuts_access(db, admin, login):
    paulo, client = user_id(db, "paulo.henrique"), login("paulo.henrique")
    ok(admin.put(f"/api/users/{paulo}/active", json={"active": False}))
    fails(client.get("/api/me"), 401)
    person = ok(admin.put(f"/api/users/{paulo}/active", json={"active": True}))
    assert (person["active"], person["role"]) == (True, "employee")
    boss = user_id(db, "admin")
    fails(admin.put(f"/api/users/{boss}/active", json={"active": False}), 400, "não pode ser desativada")


def test_people_import(db, manager, login):
    people = [u for u in ok(manager.get("/api/users")) if u["active"] and u["name"] != "Lucas Carvalho"]
    rows = [{"line": i, "name": u["name"], "email": u["email"]} for i, u in enumerate(people, 2)]
    rows.append({"line": 99, "name": "Recém Chegada", "email": "recem@marlabs.com", "team": "Dados"})
    preview = ok(manager.post("/api/users/import", json={"rows": rows}))
    assert [u["name"] for u in preview["deactivate"]] == ["Lucas Carvalho"]
    assert user_id(db, "recem") is None

    commit = {"rows": rows, "commit": True}
    fails(manager.post("/api/users/import", json=commit | {"expect_deactivate": 0}), 400, "mudou desde a conferência")
    result = ok(manager.post("/api/users/import", json=commit | {"expect_deactivate": 1}))
    assert [p["email"] for p in result["passwords"]] == ["recem@marlabs.com"]
    login("recem", result["passwords"][0]["password"])
    again = ok(manager.post("/api/users/import", json={"rows": rows}))
    assert {r["status"] for r in again["rows"]} == {"unchanged"} and not again["deactivate"]


def test_admin_is_in_the_people_sheet_and_never_dismissed(db, manager, admin):
    boss = user_id(db, "admin")
    people = [u for u in ok(manager.get("/api/users")) if u["active"] and u["id"] != boss]
    rows = [{"line": i, "name": u["name"], "email": u["email"]} for i, u in enumerate(people, 2)]
    # fora da planilha: o admin não é desligado nem perde o perfil
    assert ok(manager.post("/api/users/import", json={"rows": rows}))["deactivate"] == []
    ok(manager.post("/api/users/import", json={"rows": rows, "commit": True, "expect_deactivate": 0}))
    assert ok(admin.get("/api/me"))["role"] == "admin"
    # na planilha: o RH só pode deixá-lo igual; quem muda os dados dele é o próprio admin
    row = {"line": 99, "name": "Admin geral", "email": "admin@marlabs.com", "job_title": "Diretor"}
    again = ok(manager.post("/api/users/import", json={"rows": [*rows, row]}))
    assert (again["rows"][-1]["status"], "Somente o admin geral" in again["rows"][-1]["message"]) == ("error", True)
    result = ok(admin.post("/api/users/import", json={"rows": [*rows, row], "commit": True, "expect_deactivate": 0}))
    assert result["rows"][-1]["status"] == "updated"
    assert next(u for u in ok(manager.get("/api/users")) if u["id"] == boss)["job_title"] == "Diretor"
    assert ok(admin.get("/api/me"))["role"] == "admin"


def test_admin_account_is_protected_from_the_hr_manager(db, manager, admin):
    boss, renata = user_id(db, "admin"), user_id(db, "renata.dias")
    person = {u["id"]: u for u in ok(manager.get("/api/users"))}
    fails(manager.put(f"/api/users/{boss}", json=person[boss] | {"name": "Outro nome"}), 403, "Somente o admin geral")
    fails(manager.put(f"/api/users/{boss}/active", json={"active": False}), 403, "Somente o admin geral")
    fails(manager.put(f"/api/users/{boss}/active", json={"active": True}), 403, "Somente o admin geral")
    fails(manager.post("/api/users/passwords", json={"ids": [boss]}), 403, "Somente o admin geral")
    # o admin mexe nos gestores e na própria conta, mas ninguém desativa o admin
    assert ok(admin.put(f"/api/users/{renata}", json=person[renata] | {"team": "Novo"}))["team"] == "Novo"
    assert ok(admin.put(f"/api/users/{renata}/active", json={"active": False}))["active"] is False
    assert ok(admin.put(f"/api/users/{boss}", json=person[boss] | {"team": "Diretoria"}))["team"] == "Diretoria"
    fails(admin.put(f"/api/users/{boss}/active", json={"active": False}), 400, "não pode ser desativada")


# ---------- importação de treinamentos ----------
def test_simultaneous_imports_do_not_duplicate(app, login):
    row = {"line": 2, "email": "ana.souza@marlabs.com", "category": "Inglês", "course": "Importado", "hours": 3}
    row["date"] = "10/05/2026"
    clients = [login("carla.mendes") for _ in range(4)]
    already = len(ok(clients[0].get("/api/trainings?scope=all&source=import")))  # histórico de exemplo
    assert ok(clients[0].post("/api/trainings/import", json={"rows": [row]}))["created"] == 0
    with ThreadPoolExecutor() as pool:
        calls = pool.map(lambda c: c.post("/api/trainings/import", json={"rows": [row], "commit": True}), clients)
    assert sorted(ok(r)["created"] for r in calls) == [0, 0, 0, 1]
    assert len(ok(clients[0].get("/api/trainings?scope=all&source=import"))) == already + 1


# ---------- edição pelo RH ----------
def edit(client, training_id, **change):
    return client.put(f"/api/trainings/{training_id}", json=FORM | change)


def find(client, training_id):
    return next(t for t in ok(client.get("/api/trainings?scope=all")) if t["id"] == training_id)


def test_edit_updates_progress_and_keeps_history(employee, manager, admin, login):
    new_id = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    ok(manager.post("/api/trainings/approve", json={"ids": [new_id]}))
    before, counted = find(manager, new_id), ok(employee.get("/api/progress?year=2026"))["totals"]["approved"]

    assert ok(edit(manager, new_id)) == {"changed": False}
    assert ok(edit(manager, new_id, hours="3,25", category_id=2)) == {"changed": True}
    assert ok(edit(admin, new_id, hours="3,25", category_id=2, name="Corrigido")) == {"changed": True}
    after = find(manager, new_id)
    changed = {"hours": 3.25, "name": "Corrigido", "category_id": 2}
    changed |= {"category_key": "ingles", "category_name": "Aulas de Inglês"}
    assert after == before | changed  # status, certificado, origem e aprovação continuam
    assert ok(employee.get("/api/progress?year=2026"))["totals"]["approved"] == counted + 1.75

    url = f"/api/trainings/{new_id}/changes"
    last, first = ok(manager.get(url))
    assert last["fields"] == [{"field": "name", "from": "Curso novo", "to": "Corrigido"}]
    assert first["author_name"] == "Carla Mendes"
    assert first["fields"] == [
        {"field": "category_id", "from": "Treinamentos Técnicos e Comportamentais", "to": "Aulas de Inglês"},
        {"field": "hours", "from": 1.5, "to": 3.25},
    ]
    fails(login("bruno.lima").get(url), 403)
    ok(manager.delete(f"/api/trainings/{new_id}"))
    fails(manager.get(url), 404)


def test_who_and_what_can_be_edited(employee, manager):
    new_id = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    fails(edit(employee, new_id, hours="9"), 403, "gestores do RH")
    fails(edit(manager, 999999), 404)
    fails(edit(manager, new_id, hours="0"), 400, "horas")
    fails(edit(manager, new_id, institution=""), 400, "instituição")
    ok(edit(manager, new_id, hours="2"))
    assert find(manager, new_id)["status"] == "pending"
    ok(manager.post("/api/trainings/reject", json={"ids": [new_id], "reason": "Certificado ilegível."}))
    fails(edit(manager, new_id, hours="3"), 400, "recusado")


def test_completion_date_is_required(db, employee, manager):
    missing = FORM | {"completion_date": " "}
    fails(employee.post("/api/trainings", data=missing, files={"file": PDF}), 400, "Informe a data de conclusão")
    launch = missing | {"user_ids": [str(user_id(db, "ana.souza"))]}
    fails(manager.post("/api/trainings/batch", data=launch), 400, "Informe a data de conclusão")
    row = {"line": 2, "email": "ana.souza@marlabs.com", "category": "Técnicos", "course": "Sem data", "hours": "2"}
    result = ok(manager.post("/api/trainings/import", json={"rows": [row], "commit": True}))
    assert (result["created"], result["rows"][0]["status"]) == (0, "error")


def test_old_training_without_date(db, employee, manager):
    """Registros de antes da data obrigatória continuam no mesmo ano até o RH editar, e aí a data é exigida."""
    new_id = ok(employee.post("/api/trainings", data=FORM, files={"file": PDF}))["id"]
    training = db.get_one(Training, new_id)
    training.completion_date, training.cycle_date = None, date(2024, 12, 31)
    db.commit()

    assert ok(manager.post("/api/trainings/approve", json={"ids": [new_id]})) == {"approved": 1}
    fails(edit(manager, new_id, completion_date="", name="Nome corrigido"), 400, "Informe a data de conclusão")
    assert find(manager, new_id)["cycle_date"] == "2024-12-31"
    ok(edit(manager, new_id, completion_date="2023-05-10"))
    assert find(manager, new_id)["cycle_date"] == "2023-05-10"


def test_edited_training_is_not_imported_again(manager):
    row = {"line": 2, "email": "ana.souza@marlabs.com", "category": "Técnicos", "course": "Javva", "hours": "2"}
    row["date"] = "10/05/2025"

    def status(**change):
        return ok(manager.post("/api/trainings/import", json={"rows": [row | change]}))["rows"][0]["status"]

    ok(manager.post("/api/trainings/import", json={"rows": [row], "commit": True}))
    new_id = ok(manager.get("/api/trainings?scope=all&q=Javva"))[0]["id"]
    ok(edit(manager, new_id, name="Jawa", completion_date="2025-05-10"))
    ok(edit(manager, new_id, name="Java", completion_date="2025-05-11"))
    assert status() == "duplicate"  # a planilha antiga
    assert status(course="Java", date="11/05/2025") == "duplicate"  # a planilha corrigida
    assert status(course="Outro") == "ok"


# ---------- infraestrutura ----------
def test_health(anonymous):
    assert ok(anonymous.get("/api/health")) and ok(anonymous.get("/api/health/ready"))


def test_invalid_request_message(manager):
    fails(manager.post("/api/trainings/approve", json={"ids": ["x"]}), 422, "Dados inválidos")


def test_sample_reset_never_erases_real_data(empty_db):
    empty_db.add(User(name="Real", email="real@empresa.com", role="employee"))
    empty_db.commit()
    assert load_sample(empty_db, get_storage()) is False
    with pytest.raises(NotSampleDatabase):
        load_sample(empty_db, get_storage(), reset=True)
    assert empty_db.scalar(select(User.name)) == "Real"


def test_sample_reset(db):
    load_sample(db, get_storage(), reset=True)
    assert len(list(db.scalars(select(Training.id)))) == 292


def test_first_admin(app, empty_db, capsys):
    with pytest.raises(SystemExit):
        cli.admin(None)
    cli.admin("Chefe@Empresa.com")
    password = capsys.readouterr().out.strip().rsplit(" ", 1)[1]
    with TestClient(app) as client:
        me = ok(client.post("/api/auth/login", json={"email": "chefe@empresa.com", "password": password}))
        assert (me["role"], me["must_change"]) == ("admin", True)


def test_admin_command_promotes_an_imported_employee(app, empty_db, capsys):
    empty_db.add(User(name="Chefe", email="chefe@empresa.com", role="employee"))
    empty_db.commit()
    cli.admin("chefe@empresa.com")
    password = capsys.readouterr().out.strip().rsplit(" ", 1)[1]
    with TestClient(app) as client:
        me = ok(client.post("/api/auth/login", json={"email": "chefe@empresa.com", "password": password}))
        assert (me["name"], me["role"]) == ("Chefe", "admin")


def test_s3_storage(monkeypatch):
    for name, value in (
        ("AWS_ACCESS_KEY_ID", "x"),
        ("AWS_SECRET_ACCESS_KEY", "x"),
        ("AWS_DEFAULT_REGION", "us-east-1"),
    ):
        monkeypatch.setenv(name, value)
    with mock_aws():
        boto3.client("s3").create_bucket(Bucket="certificados-teste")
        storage = S3Storage("certificados-teste", "certificados/")
        storage.save("a.pdf", b"conteudo", "application/pdf")
        assert b"".join(storage.read("a.pdf")) == b"conteudo"
        storage.delete("a.pdf")
        assert storage.read("a.pdf") is None


# ---------- limites dos campos ----------
@pytest.mark.parametrize(
    "change",
    [
        {"name": "n" * 500, "institution": "i" * 500, "description": "d" * 5000},
        {"name": "a\x00b", "institution": "a\x00b", "description": "a\x00b"},
    ],
)
def test_oversized_text_is_saved_within_the_limit(employee, change):
    files = {"file": ("a" * 300 + ".pdf", *PDF[1:])}
    new_id = ok(employee.post("/api/trainings", data=FORM | change, files=files))["id"]
    item = next(t for t in ok(employee.get("/api/trainings")) if t["id"] == new_id)
    assert len(item["name"]) <= 200 and len(item["institution"]) <= 200 and len(item["description"]) <= 2000
    assert len(item["cert_name"]) <= 200 and "\x00" not in item["name"] + item["description"]


def test_line_breaks_count_once(employee):
    text = "a\r\n" * 999 + "ab"  # 2000 caracteres na tela
    new_id = ok(employee.post("/api/trainings", data=FORM | {"description": text}, files={"file": PDF}))["id"]
    item = next(t for t in ok(employee.get("/api/trainings")) if t["id"] == new_id)
    assert item["description"] == text.replace("\r\n", "\n")


@pytest.mark.parametrize("hours", ["0", "0,001", "1000,01", "1" * 40])
def test_hours_out_of_range(employee, hours):
    fails(employee.post("/api/trainings", data=FORM | {"hours": hours}, files={"file": PDF}), 400, "horas")


def test_other_limits(anonymous, manager):
    fails(manager.put("/api/settings", json={"annual_goal": "9" * 40}), 400, "Meta anual")
    fails(manager.put("/api/categories/1", json={"max_hours": "9" * 40}), 400, "Valores")
    long_email = "a" * 200 + "@marlabs.com"
    fails(manager.post("/api/users", json={"name": "X", "email": long_email}), 400, "E-mail muito longo")
    rows = [{"line": 2, "name": "X", "email": long_email}]
    checked = ok(manager.post("/api/users/import", json={"rows": rows}))
    assert "E-mail muito longo" in checked["rows"][0]["message"]
    for email in (long_email, "\u0130" * 160, "a\x00@marlabs.com"):
        fails(anonymous.post("/api/auth/login", json={"email": email, "password": "x"}), 401)
