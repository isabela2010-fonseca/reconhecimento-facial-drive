#Cria e conecta ao arquivo banco.db usando SQLite e 
# gerencia as sessões com o banco

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from app.models import Admin, Base

load_dotenv()

DATABASE_URL = "sqlite:///./banco.db"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db():
    Base.metadata.create_all(bind=engine)

    email_inicial = os.getenv("INITIAL_ADMIN_EMAIL", "").strip().lower()
    nome_inicial = os.getenv("INITIAL_ADMIN_NOME", "Administrador").strip()

    if email_inicial:
        db = SessionLocal()
        try:
            existente = db.query(Admin).filter(Admin.email == email_inicial).first()
            if not existente:
                novo_admin = Admin(nome=nome_inicial, email=email_inicial)
                db.add(novo_admin)
                db.commit()
        finally:
            db.close()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()