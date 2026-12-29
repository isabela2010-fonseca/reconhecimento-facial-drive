#Define o formato das tabelas admins e eventos 
#(colunas, tipos de dados e a ligação admin_id -> admins.id)

from datetime import datetime
from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class Admin(Base):
    __tablename__ = "admins"

    id = Column(Integer, primary_key=True, index=True)
    nome = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    foto_url = Column(String(500), nullable=True)
    criado_em = Column(DateTime, default=datetime.utcnow, nullable=False)

    eventos = relationship("Evento", back_populates="admin", cascade="all, delete-orphan")


class Evento(Base):
    __tablename__ = "eventos"

    id = Column(Integer, primary_key=True, index=True)
    slug_link = Column(String(140), unique=True, index=True, nullable=False)
    titulo = Column(String(160), nullable=False)
    drive_folder_url = Column(String(600), nullable=False)
    admin_id = Column(Integer, ForeignKey("admins.id"), nullable=False)
    criado_em = Column(DateTime, default=datetime.utcnow, nullable=False)
    data_validade = Column(Date, nullable=True)

    admin = relationship("Admin", back_populates="eventos")