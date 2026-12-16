"""Onde ficam os certificados: bucket S3 privado (AWS) ou uma pasta (desenvolvimento)."""

import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Protocol

import boto3
from botocore.exceptions import ClientError
from fastapi import HTTPException, UploadFile

from .config import get_settings
from .errors import bad_request

MAX_FILE = 10 * 1024 * 1024


class Storage(Protocol):
    def save(self, key: str, data: bytes, content_type: str) -> None: ...
    def read(self, key: str) -> Iterator[bytes] | None: ...
    def delete(self, key: str) -> None: ...


class FolderStorage:
    def __init__(self, folder: Path):
        self.folder = folder
        folder.mkdir(parents=True, exist_ok=True)

    def save(self, key: str, data: bytes, content_type: str) -> None:
        (self.folder / key).write_bytes(data)

    def read(self, key: str) -> Iterator[bytes] | None:
        path = self.folder / key
        return iter([path.read_bytes()]) if path.is_file() else None

    def delete(self, key: str) -> None:
        (self.folder / key).unlink(missing_ok=True)


class S3Storage:
    """As credenciais vêm da função (task role) do ECS; não há chave de acesso na configuração."""

    def __init__(self, bucket: str, prefix: str):
        self.bucket, self.prefix = bucket, prefix
        self.client = boto3.client("s3")

    def save(self, key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(Bucket=self.bucket, Key=self.prefix + key, Body=data, ContentType=content_type)

    def read(self, key: str) -> Iterator[bytes] | None:
        try:
            return self.client.get_object(Bucket=self.bucket, Key=self.prefix + key)["Body"].iter_chunks(64 * 1024)
        except ClientError as e:
            if e.response["Error"]["Code"] in ("NoSuchKey", "404"):
                return None
            raise

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=self.prefix + key)


@lru_cache
def get_storage() -> Storage:
    s = get_settings()
    if bool(s.s3_bucket) == bool(s.uploads_dir):
        raise RuntimeError("Configure S3_BUCKET (AWS) ou UPLOADS_DIR (desenvolvimento), um dos dois.")
    return S3Storage(s.s3_bucket, s.s3_prefix) if s.s3_bucket else FolderStorage(s.uploads_dir)


@dataclass
class Certificate:
    key: str
    name: str
    type: str
    data: bytes


def _detect_type(data: bytes) -> tuple[str, str] | None:
    """O tipo vem do conteúdo, não do que o navegador informou."""
    if b"%PDF-" in data[:1024]:
        return "application/pdf", ".pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", ".webp"
    return None


def read_certificate(file: UploadFile | None) -> Certificate | None:
    if file is None or not file.filename:
        return None
    data = file.file.read(MAX_FILE + 1)
    if len(data) > MAX_FILE:
        raise HTTPException(413, "Arquivo muito grande (máx. 10 MB).")
    detected = _detect_type(data)
    if not detected:
        raise bad_request("Formato de arquivo não aceito. Envie PDF, JPG ou PNG.")
    content_type, ext = detected
    return Certificate(uuid.uuid4().hex + ext, file.filename.replace("\x00", "")[-200:], content_type, data)
