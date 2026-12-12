import base64
import binascii
import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
import bcrypt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import (
    BigInteger, DateTime, Enum, ForeignKey, Integer, JSON, LargeBinary,
    String, create_engine, func, select
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

load_dotenv()

MYSQL_HOST = os.getenv("MYSQL_HOST", "127.0.0.1")
MYSQL_PORT = os.getenv("MYSQL_PORT", "3306")
MYSQL_USER = os.getenv("MYSQL_USER", "root")
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "photobooth")
JWT_SECRET = os.getenv("JWT_SECRET", "change-this-secret-before-production")

DATABASE_URL = (
    f"mysql+pymysql://{MYSQL_USER}:{MYSQL_PASSWORD}@{MYSQL_HOST}:{MYSQL_PORT}/"
    f"{MYSQL_DATABASE}?charset=utf8mb4"
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_recycle=1800)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Admin(Base):
    __tablename__ = "admins"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Template(Base):
    __tablename__ = "templates"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(Enum("draft", "active", "archived"), default="draft", index=True)
    config: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class BoothSession(Base):
    __tablename__ = "booth_sessions"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    public_id: Mapped[str] = mapped_column(String(36), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255), default="")
    phone: Mapped[str] = mapped_column(String(50), default="")
    status: Mapped[str] = mapped_column(
        Enum("pending", "generated", "downloaded", "printed"), default="generated"
    )
    template_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("templates.id"), nullable=True)
    strip_image: Mapped[bytes] = mapped_column(LargeBinary(length=2**32 - 1))
    strip_mime: Mapped[str] = mapped_column(String(80), default="image/jpeg")
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
    photos: Mapped[list["SessionPhoto"]] = relationship(cascade="all, delete-orphan")


class SessionPhoto(Base):
    __tablename__ = "session_photos"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("booth_sessions.id"))
    position: Mapped[int] = mapped_column(Integer)
    image_data: Mapped[bytes] = mapped_column(LargeBinary(length=2**32 - 1))
    mime_type: Mapped[str] = mapped_column(String(80), default="image/jpeg")


class Setting(Base):
    __tablename__ = "settings"
    setting_key: Mapped[str] = mapped_column(String(100), primary_key=True)
    setting_value: Mapped[dict[str, Any]] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class LoginBody(BaseModel):
    email: EmailStr
    password: str


class TemplateBody(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    status: str = "draft"
    config: dict[str, Any]


class SessionBody(BaseModel):
    name: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=50)
    template_id: int | None = None
    photos: list[str] = Field(min_length=1, max_length=10)
    strip: str


class SettingsBody(BaseModel):
    values: dict[str, Any]


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def decode_data_uri(value: str) -> tuple[str, bytes]:
    if not value.startswith("data:") or ";base64," not in value:
        raise HTTPException(422, "Image must be a base64 data URI")
    header, encoded = value.split(",", 1)
    mime = header[5:].split(";", 1)[0]
    try:
        return mime, base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise HTTPException(422, "Invalid base64 image")


def create_token(admin: Admin) -> str:
    payload = {
        "sub": str(admin.id),
        "email": admin.email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def require_admin(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> Admin:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Authentication required")
    try:
        payload = jwt.decode(authorization[7:], JWT_SECRET, algorithms=["HS256"])
        admin = db.get(Admin, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        admin = None
    if not admin:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    return admin


app = FastAPI(title="Photobooth API", version="1.0.0")
origins = [x.strip() for x in os.getenv("FRONTEND_ORIGINS", "").split(",") if x.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=bool(origins),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        email = os.getenv("ADMIN_EMAIL", "admin@photobooth.app").lower()
        if not db.scalar(select(Admin).where(Admin.email == email)):
            db.add(Admin(
                email=email,
                password_hash=bcrypt.hashpw(
                    os.getenv("ADMIN_PASSWORD", "admin123").encode(),
                    bcrypt.gensalt(),
                ).decode(),
            ))
            db.commit()


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(select(1))
    return {"status": "ok", "database": MYSQL_DATABASE}


@app.post("/api/auth/login")
def login(body: LoginBody, db: Session = Depends(get_db)):
    admin = db.scalar(select(Admin).where(Admin.email == body.email.lower()))
    if not admin or not bcrypt.checkpw(body.password.encode(), admin.password_hash.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return {"access_token": create_token(admin), "token_type": "bearer", "email": admin.email}


@app.get("/api/templates")
def list_templates(db: Session = Depends(get_db)):
    rows = db.scalars(select(Template).order_by(Template.updated_at.desc())).all()
    return [
        {**row.config, "id": row.id, "name": row.name, "status": row.status,
         "updated": row.updated_at.strftime("%b %d, %Y")}
        for row in rows
    ]


@app.post("/api/templates")
def save_template(
    body: TemplateBody,
    db: Session = Depends(get_db),
    _: Admin = Depends(require_admin),
):
    if body.status not in {"draft", "active", "archived"}:
        raise HTTPException(422, "Invalid template status")
    if body.status == "active":
        for item in db.scalars(select(Template).where(Template.status == "active")):
            item.status = "draft"
    row = Template(name=body.name, status=body.status, config=body.config)
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id}


@app.put("/api/templates/{template_id}")
def update_template(
    template_id: int,
    body: TemplateBody,
    db: Session = Depends(get_db),
    _: Admin = Depends(require_admin),
):
    row = db.get(Template, template_id)
    if not row:
        raise HTTPException(404, "Template not found")
    if body.status == "active":
        for item in db.scalars(select(Template).where(Template.status == "active", Template.id != template_id)):
            item.status = "draft"
    row.name, row.status, row.config = body.name, body.status, body.config
    db.commit()
    return {"id": row.id}


@app.delete("/api/templates/{template_id}", status_code=204)
def delete_template(
    template_id: int,
    db: Session = Depends(get_db),
    _: Admin = Depends(require_admin),
):
    row = db.get(Template, template_id)
    if not row:
        raise HTTPException(404, "Template not found")
    db.delete(row)
    db.commit()


@app.post("/api/sessions")
def create_session(body: SessionBody, db: Session = Depends(get_db)):
    strip_mime, strip_bytes = decode_data_uri(body.strip)
    row = BoothSession(
        public_id=str(uuid.uuid4()),
        name=body.name,
        phone=body.phone,
        status="generated",
        template_id=body.template_id,
        strip_image=strip_bytes,
        strip_mime=strip_mime,
    )
    db.add(row)
    db.flush()
    for position, photo in enumerate(body.photos, start=1):
        mime, image = decode_data_uri(photo)
        db.add(SessionPhoto(session_id=row.id, position=position, image_data=image, mime_type=mime))
    db.commit()
    return {"id": f"S-{row.id:04d}", "public_id": row.public_id, "download_url": f"/api/download/{row.public_id}"}


@app.get("/api/download/{public_id}")
def download_strip(public_id: str, db: Session = Depends(get_db)):
    row = db.scalar(select(BoothSession).where(BoothSession.public_id == public_id))
    if not row:
        raise HTTPException(404, "Photo strip not found")
    row.status = "downloaded"
    db.commit()
    return Response(
        row.strip_image,
        media_type=row.strip_mime,
        headers={"Content-Disposition": f'attachment; filename="photo-strip-{row.id}.jpg"'},
    )


@app.get("/api/sessions")
def list_sessions(
    search: str = Query(default="", max_length=100),
    db: Session = Depends(get_db),
    _: Admin = Depends(require_admin),
):
    stmt = select(BoothSession).order_by(BoothSession.created_at.desc())
    if search:
        stmt = stmt.where(
            BoothSession.name.like(f"%{search}%") |
            BoothSession.public_id.like(f"%{search}%")
        )
    rows = db.scalars(stmt.limit(500)).all()
    return [
        {
            "id": f"S-{row.id:04d}",
            "public_id": row.public_id,
            "name": row.name or "Guest",
            "phone": row.phone,
            "time": row.created_at.isoformat(),
            "status": row.status,
            "download_url": f"/api/download/{row.public_id}",
        }
        for row in rows
    ]


@app.delete("/api/sessions/{session_id}", status_code=204)
def delete_session(
    session_id: int,
    db: Session = Depends(get_db),
    _: Admin = Depends(require_admin),
):
    row = db.get(BoothSession, session_id)
    if not row:
        raise HTTPException(404, "Session not found")
    db.delete(row)
    db.commit()


@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db)):
    return {row.setting_key: row.setting_value for row in db.scalars(select(Setting)).all()}


@app.put("/api/settings")
def save_settings(
    body: SettingsBody,
    db: Session = Depends(get_db),
    _: Admin = Depends(require_admin),
):
    for key, value in body.values.items():
        row = db.get(Setting, key)
        if row:
            row.setting_value = value
        else:
            db.add(Setting(setting_key=key, setting_value=value))
    db.commit()
    return {"saved": len(body.values)}
