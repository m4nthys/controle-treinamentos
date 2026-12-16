"""Dados de exemplo (fictícios) para desenvolvimento e demonstração. Nunca use em produção:
as contas têm senha conhecida."""

import json
import uuid
from datetime import date, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from .config import get_settings
from .models import LoginAttempt, Setting, Training, User, UserSession
from .rules.text import format_number
from .security import hash_password
from .storage import Storage

SAMPLE_FLAG = "sample"  # marca, em settings, a base criada com estes dados
SAMPLE_PASSWORD = "treinamentos2026"
SAMPLE_ACCOUNTS = [
    {"email": "admin@marlabs.com", "name": "Admin geral", "hint": "Gestão completa e definição dos gestores"},
    {"email": "carla.mendes@marlabs.com", "name": "Carla Mendes", "hint": "Gestor do RH: a própria meta + gestão"},
    {"email": "igor.castro@marlabs.com", "name": "Igor Castro", "hint": "Funcionário do RH sem acesso de gestão"},
    {"email": "ana.souza@marlabs.com", "name": "Ana Souza", "hint": "Funcionário"},
]
DATA_FILE = Path(__file__).with_name("sample_data.json")


class NotSampleDatabase(Exception):
    pass


def load_sample(db: Session, storage: Storage, *, reset: bool = False) -> bool:
    """Carrega os dados em uma base sem funcionários. Devolve False se ela já tem dados.

    reset=True apaga tudo antes, mas só em uma base que foi criada com dados de exemplo.
    """
    if db.scalar(select(func.count()).select_from(User)):
        if not reset:
            return False
        if not db.get(Setting, SAMPLE_FLAG):
            raise NotSampleDatabase("Esta base não foi criada com dados de exemplo. Nada foi apagado.")
        for key in db.scalars(select(Training.cert_key).where(Training.cert_key.is_not(None)).distinct()):
            storage.delete(key)
        for table in (Training, UserSession, LoginAttempt, User):
            db.execute(delete(table))

    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    password = hash_password(SAMPLE_PASSWORD)
    names = {u["id"]: u["name"] for u in data["users"]}
    db.add_all(
        User(**u | {"deactivated_at": _timestamp(u["deactivated_at"])}, password_hash=password) for u in data["users"]
    )
    db.flush()
    for t in data["trainings"]:
        completed = date.fromisoformat(t["completion_date"])
        cert = {}
        if t["source"] == "employee":
            cert = {"cert_key": f"{uuid.uuid4().hex}.pdf", "cert_name": f"certificado-{t['id']}.pdf"}
            cert["cert_type"] = "application/pdf"
            pdf = certificate_pdf(names[t["user_id"]], t["name"], t["hours"], completed)
            storage.save(cert["cert_key"], pdf, cert["cert_type"])
        dates = {
            "completion_date": completed,
            "cycle_date": completed,
            "created_at": _timestamp(t["created_at"]),
            "reviewed_at": _timestamp(t["reviewed_at"]),
        }
        db.add(Training(**t | dates | cert))
    db.merge(Setting(key=SAMPLE_FLAG, value="1"))
    db.flush()
    # os ids vieram prontos: avança as sequências para o próximo cadastro
    for table in ("users", "trainings"):
        db.execute(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}))"))
    db.commit()
    return True


def _timestamp(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value).replace(tzinfo=get_settings().tz) if value else None


def certificate_pdf(name: str, course: str, hours: float, completed: date) -> bytes:
    return make_pdf(
        [
            "CERTIFICADO DE CONCLUSÃO",
            "",
            f"Certificamos que {name}",
            f'concluiu o curso "{course}"',
            f"com carga horária de {format_number(hours)} hora(s) em {completed:%d/%m/%Y}.",
            "",
            "(documento de exemplo)",
        ]
    )


def make_pdf(lines: list[str]) -> bytes:
    """PDF mínimo de uma página, só para os certificados de exemplo."""

    def command(i: int, line: str) -> str:
        escaped = line.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")
        return f"{'0 -30 Td ' if i else ''}/F1 {14 if i else 22} Tf ({escaped}) Tj"

    content = "BT 60 480 Td " + " ".join(command(i, line) for i, line in enumerate(lines)) + " ET"
    objects: list[Any] = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595]"
        " /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        f"<< /Length {len(content)} >>\nstream\n{content}\nendstream",
    ]
    out, offsets = "%PDF-1.4\n", []
    for i, obj in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{obj}\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n"
    out += "".join(f"{o:010d} 00000 n \n" for o in offsets)
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF"
    return out.encode("latin-1", "replace")  # 1 caractere = 1 byte, então os offsets batem
