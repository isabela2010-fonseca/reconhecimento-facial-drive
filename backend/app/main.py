#Recebe os pedidos do React (ex.: validar login do Google na tabela admins, 
# criar um evento novo ligado ao admin, ou buscar os dados de um evento pelo 
# link do convidado).

import json
import os
import re
import uuid
from datetime import date
from io import BytesIO
from pathlib import Path
from typing import Optional
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db, init_db
from app.models import Admin, Evento

BASE_DIR = Path(__file__).resolve().parent.parent
env_file = BASE_DIR / ".env"

if env_file.exists():
    for linha in env_file.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            chave, valor = linha.split("=", 1)
            os.environ.setdefault(chave.strip(), valor.strip().strip('"').strip("'"))

app = FastAPI(title="Face React API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://reconhecimento-facial-drive-4qp2.onrender.com"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_DRIVE_API_KEY = os.getenv("GOOGLE_DRIVE_API_KEY")


def _extrair_folder_id(drive_url: Optional[str]) -> Optional[str]:
    if not drive_url:
        return None
    m = re.search(r"/folders/([a-zA-Z0-9_-]+)", drive_url)
    if m:
        return m.group(1)
    m = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", drive_url)
    if m:
        return m.group(1)
    return None


def _http_get_bytes(url: str) -> bytes:
    req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urlopen(req, timeout=30) as resp:
        return resp.read()


@app.on_event("startup")
def on_startup():
    init_db()


class GoogleLoginRequest(BaseModel):
    credential: str


class CriarEventoRequest(BaseModel):
    titulo: str
    drive_folder_url: str
    data_validade: Optional[date] = None


class AtualizarEventoRequest(BaseModel):
    titulo: str
    drive_folder_url: str
    data_validade: Optional[date] = None


def verificar_token_google(token: str) -> dict:
    try:
        info = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            GOOGLE_CLIENT_ID,
        )
        return info
    except Exception:
        raise HTTPException(status_code=401, detail="Token do Google inválido ou expirado.")


def obter_admin_atual(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
) -> Admin:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token de autenticação ausente.")

    token = authorization.split(" ", 1)[1]
    info = verificar_token_google(token)
    email = info.get("email", "").lower()

    admin = db.query(Admin).filter(Admin.email == email).first()
    admin = db.query(Admin).filter(Admin.email == email).first()
    if not admin:
        admin = Admin(
            email=email,
            nome=nome,
            foto_url=foto,
        )
        db.add(admin)
    else:
        admin.nome = nome
        if foto:
            admin.foto_url = foto

    db.commit()
    db.refresh(admin)
    return admin


def verificar_validade_evento(evento: Evento):
    if evento.data_validade and date.today() > evento.data_validade:
        raise HTTPException(
            status_code=410,
            detail="Este evento expirou e não está mais disponível.",
        )


def gerar_slug(titulo: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", titulo.lower()).strip("-") or "evento"
    sufixo = uuid.uuid4().hex[:6]
    return f"{base}-{sufixo}"


@app.post("/auth/google")
def login_admin_google(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    info = verificar_token_google(payload.credential)
    email = info.get("email", "").lower()
    nome = info.get("name", "Administrador")
    foto = info.get("picture")

    admin = db.query(Admin).filter(Admin.email == email).first()
    if not admin:
        raise HTTPException(
            status_code=403,
            detail="Esta conta Google não tem permissão de administrador.",
        )

    admin.nome = nome
    if foto:
        admin.foto_url = foto
    db.commit()
    db.refresh(admin)

    eventos = [
        {
            "id": ev.id,
            "titulo": ev.titulo,
            "slug_link": ev.slug_link,
            "drive_folder_url": ev.drive_folder_url,
            "data_validade": ev.data_validade.isoformat() if ev.data_validade else None,
        }
        for ev in admin.eventos
    ]

    return {
        "admin": {
            "id": admin.id,
            "nome": admin.nome,
            "email": admin.email,
            "foto_url": admin.foto_url,
        },
        "eventos": eventos,
    }


@app.post("/eventos")
def criar_evento(
    payload: CriarEventoRequest,
    admin: Admin = Depends(obter_admin_atual),
    db: Session = Depends(get_db),
):
    frontend_url = os.getenv("FRONTEND_URL", "https://reconhecimento-facial-drive-4qp2.onrender.com").rstrip("/")
    slug = gerar_slug(payload.titulo)
    novo_evento = Evento(
        slug_link=slug,
        titulo=payload.titulo.strip(),
        drive_folder_url=payload.drive_folder_url.strip(),
        data_validade=payload.data_validade,
        admin_id=admin.id,
    )
    db.add(novo_evento)
    db.commit()
    db.refresh(novo_evento)

    return {
        "id": novo_evento.id,
        "titulo": novo_evento.titulo,
        "slug_link": novo_evento.slug_link,
        "drive_folder_url": novo_evento.drive_folder_url,
        "data_validade": novo_evento.data_validade.isoformat() if novo_evento.data_validade else None,
        "link_convidado": f"{frontend_url}/?evento={novo_evento.slug_link}",
    }


@app.get("/eventos/{slug_link}")
def buscar_evento_publico(slug_link: str, db: Session = Depends(get_db)):
    evento = db.query(Evento).filter(Evento.slug_link == slug_link).first()
    if not evento:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")

    verificar_validade_evento(evento)

    return {
        "id": evento.id,
        "titulo": evento.titulo,
        "slug_link": evento.slug_link,
        "drive_folder_url": evento.drive_folder_url,
        "data_validade": evento.data_validade.isoformat() if evento.data_validade else None,
        "organizador": evento.admin.nome,
    }


@app.get("/eventos/{slug_link}/foto/{file_id}")
def baixar_foto_evento(slug_link: str, file_id: str, db: Session = Depends(get_db)):
    api_key = GOOGLE_DRIVE_API_KEY or os.getenv("GOOGLE_DRIVE_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="GOOGLE_DRIVE_API_KEY não configurada no back-end.",
        )

    evento = db.query(Evento).filter(Evento.slug_link == slug_link).first()
    if not evento:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")

    verificar_validade_evento(evento)

    folder_id = _extrair_folder_id(evento.drive_folder_url)
    if not folder_id:
        raise HTTPException(status_code=400, detail="Link da pasta do Drive inválido.")

    try:
        meta_url = (
            f"https://www.googleapis.com/drive/v3/files/{file_id}?"
            + urlencode(
                {
                    "fields": "id,name,mimeType,parents",
                    "supportsAllDrives": "true",
                    "key": api_key,
                }
            )
        )
        meta = json.loads(_http_get_bytes(meta_url).decode("utf-8"))
    except Exception as e:
        raise HTTPException(status_code=403, detail=f"Arquivo não acessível no Drive: {e}")

    #parents = meta.get("parents") or []
    #if folder_id not in parents:
     #   raise HTTPException(status_code=403, detail="Arquivo não pertence à pasta deste evento.")

    try:
        media_url = (
            f"https://www.googleapis.com/drive/v3/files/{file_id}?"
            + urlencode(
                {
                    "alt": "media",
                    "supportsAllDrives": "true",
                    "key": api_key,
                }
            )
        )
        conteudo = _http_get_bytes(media_url)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Falha ao baixar imagem do Drive: {e}")

    mime_type = meta.get("mimeType") or "application/octet-stream"
    return Response(content=conteudo, media_type=mime_type)


@app.put("/eventos/{evento_id}")
def atualizar_evento(
    evento_id: int,
    payload: AtualizarEventoRequest,
    admin: Admin = Depends(obter_admin_atual),
    db: Session = Depends(get_db),
):
    evento = (
        db.query(Evento)
        .filter(Evento.id == evento_id, Evento.admin_id == admin.id)
        .first()
    )
    if not evento:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")

    evento.titulo = payload.titulo.strip()
    evento.drive_folder_url = payload.drive_folder_url.strip()
    evento.data_validade = payload.data_validade

    db.commit()
    db.refresh(evento)

    return {
        "id": evento.id,
        "titulo": evento.titulo,
        "slug_link": evento.slug_link,
        "drive_folder_url": evento.drive_folder_url,
        "data_validade": evento.data_validade.isoformat() if evento.data_validade else None,
    }


@app.delete("/eventos/{evento_id}")
def excluir_evento(
    evento_id: int,
    admin: Admin = Depends(obter_admin_atual),
    db: Session = Depends(get_db),
):
    evento = (
        db.query(Evento)
        .filter(Evento.id == evento_id, Evento.admin_id == admin.id)
        .first()
    )
    if not evento:
        raise HTTPException(status_code=404, detail="Evento não encontrado.")

    db.delete(evento)
    db.commit()

    return {"ok": True, "mensagem": "Evento excluído com sucesso."}