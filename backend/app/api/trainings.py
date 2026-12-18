import uuid
from datetime import date
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, Form, Query, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import Select, extract, func, or_, select, update
from sqlalchemy.orm import Session, contains_eager, joinedload

from ..clock import company_date, now, today
from ..database import LOCK_TRAININGS_IMPORT, lock
from ..deps import Db, Files, Manager, Me, require_manager
from ..errors import bad_request, forbidden, not_found
from ..models import Category, Training, TrainingChange, User
from ..rules.people import is_manager
from ..rules.text import InvalidDate, clean, clean_long, parse_date, parse_hours
from ..rules.trainings import duplicate_key, resolve_trainings_import
from ..storage import Certificate, read_certificate
from .categories import all_categories
from .users import all_users

router = APIRouter(prefix="/trainings", tags=["Treinamentos"])

LIST_LIMIT = 2000
PAGE_SIZE = 20
VIEW_FIELDS = (
    "id", "user_id", "category_id", "name", "institution", "description", "hours", "completion_date", "cycle_date",
    "status", "rejection_reason", "source", "cert_name", "created_at", "reviewed_at",
)  # fmt: skip


class TrainingData(BaseModel):
    """Dados de um treinamento. As mensagens para a pessoa vêm de training_values()."""

    category_id: int | None = None
    name: str = ""
    institution: str = ""
    description: str = ""
    hours: str = ""
    completion_date: str = ""


class TrainingForm(TrainingData):
    """Formulário com arquivo (multipart)."""

    file: UploadFile | None = None


class BatchForm(TrainingForm):
    user_ids: list[int] = []


class TrainingIds(BaseModel):
    ids: list[int] = []


class Rejection(TrainingIds):
    reason: str = ""


class TrainingRow(BaseModel):
    line: int
    email: Any = None
    employee: Any = None
    category: Any = None
    course: Any = None
    institution: Any = None
    hours: Any = None
    date: Any = None


class TrainingsImport(BaseModel):
    rows: list[TrainingRow] = Field(max_length=20000)
    commit: bool = False  # false só confere; true grava


multipart = Form(media_type="multipart/form-data")


def training_values(db: Session, form: TrainingData, *, need_institution: bool) -> dict[str, Any]:
    if form.category_id is None or not db.get(Category, form.category_id):
        raise bad_request("Selecione a classificação.")
    name, institution = clean(form.name, 200), clean(form.institution, 200)
    if not name:
        raise bad_request("Informe o nome do curso/certificação.")
    if need_institution and not institution:
        raise bad_request("Informe a instituição ou plataforma.")
    hours = parse_hours(form.hours)
    if hours is None:
        raise bad_request("Quantidade de horas inválida. Use um valor entre 0,01 e 1000.")
    try:
        completed = parse_date(form.completion_date)
    except InvalidDate as e:
        raise bad_request("Data de conclusão inválida.") from e
    return {
        "category_id": form.category_id,
        "name": name,
        "institution": institution or None,
        "description": clean_long(form.description) or None,
        "hours": hours,
        "completion_date": completed,
        "cycle_date": completed or today(),
    }


def cert_values(cert: Certificate | None) -> dict[str, Any]:
    return {"cert_key": cert.key, "cert_name": cert.name, "cert_type": cert.type} if cert else {}


def approved_by(manager: User, source: str) -> dict[str, Any]:
    """O que o RH lança ou importa já entra aprovado."""
    ts = now()
    return {
        "status": "approved",
        "source": source,
        "batch_id": uuid.uuid4().hex,
        "created_by": manager.id,
        "created_at": ts,
        "reviewed_by": manager.id,
        "reviewed_at": ts,
    }


def training_view(t: Training, me: User) -> dict[str, Any]:
    show_names = is_manager(me)  # quem lançou e quem analisou fica gravado, mas só a gestão vê
    return {f: getattr(t, f) for f in VIEW_FIELDS} | {
        "has_cert": t.cert_key is not None,
        "user_name": t.user.name,
        "user_email": t.user.email,
        "user_active": t.user.active,
        "category_key": t.category.key,
        "category_name": t.category.name,
        "creator_name": t.creator.name if t.creator and show_names else None,
        "reviewer_name": t.reviewer.name if t.reviewer and show_names else None,
    }


def filtered_trainings(
    me: Me,
    scope: str = "",
    user_id: int | None = None,
    active_only: bool = False,
    category_id: int | None = None,
    status: str = "",
    source: str = "",
    year: int | None = None,
    q: str = "",
    employee: str = "",
):
    """Padrão: os próprios treinamentos. scope=all (todos) e user_id (outra pessoa) são da gestão."""
    everyone = scope == "all"
    if everyone or (user_id and user_id != me.id):
        require_manager(me)
    query = select(Training).join(Training.user)
    if user_id or not everyone:
        query = query.where(Training.user_id == (user_id or me.id))
    if active_only:
        query = query.where(User.active)
    if category_id:
        query = query.where(Training.category_id == category_id)
    if status:
        query = query.where(Training.status == status)
    if source:
        query = query.where(Training.source == source)
    if year:
        query = query.where(extract("year", Training.cycle_date) == year)
    if name := q.strip():
        query = query.where(Training.name.icontains(name, autoescape=True))
    if who := employee.strip():
        query = query.where(or_(User.name.icontains(who, autoescape=True), User.email.icontains(who, autoescape=True)))
    if status == "pending":
        return query.order_by(Training.created_at, Training.id)
    return query.order_by(Training.cycle_date.desc(), Training.id.desc())


FilteredTrainings = Annotated[Select[tuple[Training]], Depends(filtered_trainings)]


def training_views(db: Session, me: User, query: Select[tuple[Training]]) -> list[dict[str, Any]]:
    query = query.options(
        contains_eager(Training.user),
        joinedload(Training.category),
        joinedload(Training.creator),
        joinedload(Training.reviewer),
    )
    return [training_view(t, me) for t in db.scalars(query)]


@router.get("")
def list_trainings(query: FilteredTrainings, me: Me, db: Db):
    return training_views(db, me, query.limit(LIST_LIMIT))


@router.get("/page")
def page_of_trainings(query: FilteredTrainings, me: Me, db: Db, page: Annotated[int, Query(ge=1)] = 1):
    """Uma página da lista. Os totais são de tudo o que os filtros encontram, não só da página."""
    approved, pending = Training.status == "approved", Training.status == "pending"
    total, total_pending, approved_hours, pending_hours = db.execute(
        query.order_by(None).with_only_columns(
            func.count(),
            func.count().filter(pending),
            func.coalesce(func.sum(Training.hours).filter(approved), 0),
            func.coalesce(func.sum(Training.hours).filter(pending), 0),
        )
    ).one()
    pages = max(1, -(-total // PAGE_SIZE))
    page = min(page, pages)  # a última página pode sumir, por exemplo ao excluir o único item dela
    all_pending = total_pending == total
    return {
        "items": training_views(db, me, query.limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)),
        "page": page,
        "pages": pages,
        "page_size": PAGE_SIZE,
        "total": total,
        "all_pending": all_pending,
        "hours": float(pending_hours if all_pending else approved_hours),
    }


@router.post("")
def submit_training(form: Annotated[TrainingForm, multipart], me: Me, db: Db, files: Files):
    """Qualquer pessoa logada (inclusive gestor e admin) envia um certificado para a aprovação do RH."""
    values = training_values(db, form, need_institution=True)
    cert = read_certificate(form.file)
    if not cert:
        raise bad_request("Anexe o certificado (campo obrigatório).")
    origin = {"status": "pending", "source": "employee", "created_by": me.id, "created_at": now()}
    training = Training(user_id=me.id, **values, **cert_values(cert), **origin)
    db.add(training)
    db.flush()
    files.save(cert.key, cert.data, cert.type)
    db.commit()
    return {"id": training.id}


@router.post("/batch")
def launch_training(form: Annotated[BatchForm, multipart], me: Manager, db: Db, files: Files):
    """RH lança um treinamento para um ou vários funcionários, com lista de presença opcional."""
    values = training_values(db, form, need_institution=False)
    query = select(User.id).where(User.id.in_(form.user_ids), User.active)
    user_ids = list(db.scalars(query))
    if not user_ids:
        raise bad_request("Selecione ao menos um funcionário.")
    cert = read_certificate(form.file)
    shared = values | cert_values(cert) | approved_by(me, "hr")
    db.add_all(Training(user_id=i, **shared) for i in user_ids)
    db.flush()
    if cert:
        files.save(cert.key, cert.data, cert.type)
    db.commit()
    return {"created": len(user_ids)}


def review(db: Session, me: User, ids: list[int], **values: Any) -> int:
    if not ids:
        raise bad_request("Nenhum item selecionado.")
    result = db.execute(
        update(Training)
        .where(Training.id.in_(ids), Training.status == "pending")
        .values(reviewed_by=me.id, reviewed_at=now(), **values)
    )
    db.commit()
    return result.rowcount


@router.post("/approve")
def approve(body: TrainingIds, me: Manager, db: Db):
    return {"approved": review(db, me, body.ids, status="approved", rejection_reason=None)}


@router.post("/reject")
def reject(body: Rejection, me: Manager, db: Db):
    reason = clean_long(body.reason)
    if len(reason) < 5:
        raise bad_request("A justificativa é obrigatória (mín. 5 caracteres).")
    return {"rejected": review(db, me, body.ids, status="rejected", rejection_reason=reason)}


@router.post("/import")
def import_trainings(body: TrainingsImport, me: Manager, db: Db):
    if not body.rows:
        raise bad_request("A planilha não tem linhas.")
    if body.commit:
        lock(db, LOCK_TRAININGS_IMPORT)
    registered = select(Training.user_id, Training.name, Training.completion_date).where(Training.status != "rejected")
    edited = select(Training.user_id, Training.original_name, Training.original_date).where(
        Training.status != "rejected", Training.original_name.is_not(None)
    )
    existing = {duplicate_key(*row) for query in (registered, edited) for row in db.execute(query)}
    rows = resolve_trainings_import([r.model_dump() for r in body.rows], all_users(db), all_categories(db), existing)
    if not body.commit:
        return {"created": 0, "rows": rows}

    valid = [r for r in rows if r["status"] in ("ok", "adjusted")]
    approval = approved_by(me, "import")
    db.add_all(
        Training(
            user_id=r["user_id"],
            category_id=r["category_id"],
            name=r["course"],
            institution=r["institution"],
            description=f"Classificação original: {r['adjusted_from']}" if r["adjusted_from"] else None,
            hours=r["hours"],
            completion_date=r["date"],
            cycle_date=r["date"] or today(),
            **approval,
        )
        for r in valid
    )
    db.commit()
    return {"created": len(valid), "rows": rows}


def changed_fields(db: Session, training: Training, values: dict[str, Any]) -> list[dict[str, Any]]:
    """O que muda no treinamento, em valores que fazem sentido no histórico (nome da categoria, data em texto)."""

    def readable(field: str, value: Any) -> Any:
        if field == "category_id":
            return db.get_one(Category, value).name
        return value.isoformat() if isinstance(value, date) else value

    return [
        {"field": field, "from": readable(field, getattr(training, field)), "to": readable(field, value)}
        for field, value in values.items()
        if getattr(training, field) != value
    ]


@router.put("/{training_id}")
def update_training(training_id: int, body: TrainingData, me: Manager, db: Db):
    """Correção pelo RH. Não muda o status, a pessoa nem o certificado, e fica registrada no histórico."""
    training = db.get(Training, training_id, with_for_update=True)
    if not training:
        raise not_found()
    if training.status == "rejected":
        raise bad_request("Um envio recusado não pode ser editado: o funcionário corrige e reenvia.")
    values = training_values(db, body, need_institution=training.source == "employee")
    del values["cycle_date"]
    changes = changed_fields(db, training, values)
    if not changes:
        return {"changed": False}

    if training.original_name is None:
        training.original_name, training.original_date = training.name, training.completion_date
    # sem mexer na data, as horas continuam no mesmo ano; sem data, vale a de envio
    if values["completion_date"] != training.completion_date:
        training.cycle_date = values["completion_date"] or company_date(training.created_at)
    for field, value in values.items():
        setattr(training, field, value)
    db.add(TrainingChange(training_id=training.id, changed_by=me.id, changed_at=now(), fields=changes))
    db.commit()
    return {"changed": True}


@router.get("/{training_id}/changes")
def list_changes(training_id: int, me: Me, db: Db):
    """Histórico de edições, da mais nova para a mais antiga. A própria pessoa também vê, sem o nome de quem editou."""
    training = db.get(Training, training_id)
    if not training:
        raise not_found()
    if not is_manager(me) and training.user_id != me.id:
        raise forbidden("Sem permissão.")
    query = (
        select(TrainingChange)
        .where(TrainingChange.training_id == training_id)
        .options(joinedload(TrainingChange.author))
        .order_by(TrainingChange.id.desc())
    )
    return [
        {
            "id": c.id,
            "changed_at": c.changed_at,
            "author_name": c.author.name if is_manager(me) else None,
            "fields": c.fields,
        }
        for c in db.scalars(query)
    ]


@router.delete("/{training_id}")
def delete_training(training_id: int, me: Me, db: Db, files: Files):
    training = db.get(Training, training_id)
    if not training:
        raise not_found()
    if not is_manager(me) and not (training.user_id == me.id and training.status == "pending"):
        raise forbidden("Você só pode cancelar envios pendentes.")
    cert_key = training.cert_key
    db.delete(training)
    db.commit()
    # a lista de presença é um arquivo só para todos os participantes
    if cert_key and not db.scalar(select(Training.id).where(Training.cert_key == cert_key).limit(1)):
        files.delete(cert_key)
    return {"ok": True}


@router.get("/{training_id}/certificate")
def get_certificate(training_id: int, me: Me, db: Db, files: Files):
    training = db.get(Training, training_id)
    if not training or not training.cert_key:
        raise not_found("Arquivo não encontrado.")
    if not is_manager(me) and training.user_id != me.id:
        raise forbidden("Sem permissão.")
    content = files.read(training.cert_key)
    if content is None:
        raise not_found("Arquivo não encontrado.")
    disposition = f"inline; filename*=UTF-8''{quote(training.cert_name, safe='')}"
    return StreamingResponse(content, media_type=training.cert_type, headers={"Content-Disposition": disposition})
