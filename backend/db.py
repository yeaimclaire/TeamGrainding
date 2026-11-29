"""Relational storage for the isolated Grainding demonstration."""

import re
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    create_engine,
    event,
    text,
)
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CreateSchema

JAKARTA = ZoneInfo("Asia/Jakarta")
QUANTITY = Numeric(12, 2)
DEMO_MANAGER_ID = 2
DEFAULT_DATABASE = f"sqlite:///{Path(__file__).with_name('grainding-demo.sqlite3')}"


def today():
    return datetime.now(JAKARTA).date()


def utcnow():
    # Naive UTC has identical behavior in PostgreSQL and the local SQLite demo.
    return datetime.now(UTC).replace(tzinfo=None)


class Base(DeclarativeBase):
    pass


class Farmer(Base):
    __tablename__ = "pengguna"
    id: Mapped[int] = mapped_column(primary_key=True)
    nama: Mapped[str] = mapped_column(String(80))
    peran: Mapped[str] = mapped_column(String(12))
    kelompok: Mapped[int]


class Field(Base):
    __tablename__ = "lahan"
    id: Mapped[int] = mapped_column(primary_key=True)
    nama: Mapped[str] = mapped_column(String(80))
    kelompok: Mapped[int]


class Cultivation(Base):
    __tablename__ = "konteks_tanam"
    id: Mapped[int] = mapped_column(primary_key=True)
    id_petani: Mapped[int] = mapped_column(ForeignKey("pengguna.id"), index=True)
    id_lahan: Mapped[int] = mapped_column(ForeignKey("lahan.id"))
    komoditas: Mapped[str] = mapped_column(String(80))
    tanggal_tanam: Mapped[date] = mapped_column(Date)


class Authored:
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    created_by: Mapped[int] = mapped_column(ForeignKey("pengguna.id"))


class Voidable(Authored):
    dibatalkan_at: Mapped[datetime | None]
    dibatalkan_oleh: Mapped[int | None] = mapped_column(ForeignKey("pengguna.id"))
    dibatalkan_alasan: Mapped[str | None] = mapped_column(String(500))


class Closable(Authored):
    ditutup_at: Mapped[datetime | None]
    ditutup_oleh: Mapped[int | None] = mapped_column(ForeignKey("pengguna.id"))
    ditutup_alasan: Mapped[str | None] = mapped_column(String(500))


class Plan(Closable, Base):
    __tablename__ = "rencana_panen"
    __table_args__ = (CheckConstraint("jumlah_target > 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    id_tanam: Mapped[int] = mapped_column(ForeignKey("konteks_tanam.id"), index=True)
    tanggal_target: Mapped[date]
    jumlah_target: Mapped[Decimal] = mapped_column(QUANTITY)
    id_satuan: Mapped[int]
    status: Mapped[str] = mapped_column(String(12), default="aktif")
    versi: Mapped[int] = mapped_column(default=1)


class Review(Authored, Base):
    __tablename__ = "tinjauan_rencana"
    id: Mapped[int] = mapped_column(primary_key=True)
    id_rencana: Mapped[int] = mapped_column(ForeignKey("rencana_panen.id"), index=True)
    keputusan: Mapped[str] = mapped_column(String(12))
    id_perkiraan: Mapped[int | None]
    status_analitik: Mapped[str] = mapped_column(String(24))
    catatan: Mapped[str | None] = mapped_column(String(500))


class ReviewAttribution(Base):
    __tablename__ = "atribusi_tinjauan_rencana"
    id_tinjauan: Mapped[int] = mapped_column(
        ForeignKey("tinjauan_rencana.id"), primary_key=True
    )
    id_petani: Mapped[int] = mapped_column(ForeignKey("pengguna.id"))


class Revision(Authored, Base):
    __tablename__ = "revisi_rencana"
    __table_args__ = (CheckConstraint("jumlah_target_baru > 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    id_rencana: Mapped[int] = mapped_column(ForeignKey("rencana_panen.id"), index=True)
    id_tinjauan: Mapped[int] = mapped_column(
        ForeignKey("tinjauan_rencana.id"), unique=True
    )
    tanggal_target_lama: Mapped[date]
    tanggal_target_baru: Mapped[date]
    jumlah_target_lama: Mapped[Decimal] = mapped_column(QUANTITY)
    jumlah_target_baru: Mapped[Decimal] = mapped_column(QUANTITY)
    alasan: Mapped[str] = mapped_column(String(500))


class Harvest(Voidable, Base):
    __tablename__ = "realisasi_panen"
    __table_args__ = (CheckConstraint("jumlah_aktual > 0"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    id_rencana: Mapped[int] = mapped_column(ForeignKey("rencana_panen.id"), index=True)
    tanggal_panen: Mapped[date]
    jumlah_aktual: Mapped[Decimal] = mapped_column(QUANTITY)
    catatan: Mapped[str | None] = mapped_column(String(500))


class Observation(Authored, Base):
    __tablename__ = "pengamatan"
    id: Mapped[int] = mapped_column(primary_key=True)
    id_tanam: Mapped[int] = mapped_column(ForeignKey("konteks_tanam.id"), index=True)
    tanggal_pengamatan: Mapped[date]
    id_kategori: Mapped[int]
    sebaran: Mapped[str] = mapped_column(String(16))
    catatan: Mapped[str | None] = mapped_column(String(500))


class Residue(Closable, Base):
    __tablename__ = "residu_tanaman"
    __table_args__ = (
        CheckConstraint("jumlah_perkiraan > 0"),
        CheckConstraint("(asal = 'panen') = (id_realisasi IS NOT NULL)"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    id_tanam: Mapped[int] = mapped_column(ForeignKey("konteks_tanam.id"), index=True)
    id_realisasi: Mapped[int | None] = mapped_column(
        ForeignKey("realisasi_panen.id"), index=True
    )
    asal: Mapped[str] = mapped_column(String(16))
    tanggal_pencatatan: Mapped[date]
    jenis_bahan: Mapped[str] = mapped_column(String(80))
    kondisi_bahan: Mapped[str] = mapped_column(String(16))
    jumlah_perkiraan: Mapped[Decimal | None] = mapped_column(QUANTITY)
    id_satuan: Mapped[int]
    catatan: Mapped[str | None] = mapped_column(String(500))


class Treatment(Voidable, Base):
    __tablename__ = "penanganan_residu"
    __table_args__ = (
        CheckConstraint("jumlah > 0"),
        CheckConstraint(
            "jenis = 'rencana' OR (jenis = 'realisasi' AND jumlah IS NOT NULL)"
        ),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    id_residu: Mapped[int] = mapped_column(ForeignKey("residu_tanaman.id"), index=True)
    jenis: Mapped[str] = mapped_column(String(12))
    id_metode: Mapped[int]
    tanggal: Mapped[date]
    jumlah: Mapped[Decimal | None] = mapped_column(QUANTITY)
    tujuan_lokasi: Mapped[str | None] = mapped_column(String(160))
    id_penanggung_jawab: Mapped[int | None] = mapped_column(ForeignKey("pengguna.id"))
    catatan: Mapped[str | None] = mapped_column(String(500))


class Receipt(Base):
    __tablename__ = "idempotency_key"
    actor_id: Mapped[int] = mapped_column(ForeignKey("pengguna.id"), primary_key=True)
    key: Mapped[str] = mapped_column(String(36), primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    response: Mapped[dict] = mapped_column(JSON)
    expires_at: Mapped[datetime] = mapped_column(index=True)


class Audit(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    jenis: Mapped[str] = mapped_column(String(24))
    entity: Mapped[str] = mapped_column(String(24))
    entity_id: Mapped[int]
    alasan: Mapped[str] = mapped_column(String(500))
    actor_id: Mapped[int] = mapped_column(ForeignKey("pengguna.id"))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class SampleBatch(Base):
    __tablename__ = "sample_batch"
    name: Mapped[str] = mapped_column(String(80), primary_key=True)


def make_engine(database_url, schema):
    url = make_url(database_url)
    if url.get_backend_name() == "postgresql":
        if not re.fullmatch(r"grainding_demo(?:_[a-z0-9_]{1,40})?", schema):
            raise ValueError("Nama skema harus diawali grainding_demo.")
        url = url.set(drivername="postgresql+psycopg")
        return create_engine(
            url,
            execution_options={"schema_translate_map": {None: schema}},
            pool_pre_ping=True,
        )
    if url.get_backend_name() != "sqlite":
        raise ValueError("Gunakan SQLite atau PostgreSQL untuk demo.")
    kwargs = {"connect_args": {"check_same_thread": False, "timeout": 12}}
    if url.database in {None, "", ":memory:"}:
        kwargs["poolclass"] = StaticPool
    engine = create_engine(url, **kwargs)

    @event.listens_for(engine, "connect")
    def configure_sqlite(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    return engine


def lock_writes(session):
    if session.bind.dialect.name == "sqlite":
        session.execute(text("BEGIN IMMEDIATE"))
    else:
        schema = session.bind.get_execution_options()["schema_translate_map"][None]
        session.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:schema))"), {"schema": schema}
        )


def initialize(engine, schema, demo=True, extended_samples=False):
    with engine.begin() as connection:
        if engine.dialect.name == "postgresql":
            connection.execute(
                text("SELECT pg_advisory_xact_lock(hashtext(:schema))"),
                {"schema": schema},
            )
            connection.execute(CreateSchema(schema, if_not_exists=True))
        Base.metadata.create_all(connection)
    with Session(engine) as session:
        lock_writes(session)
        if session.get(Farmer, 1) is None:
            seed(session, demo)
        if demo and session.get(Farmer, DEMO_MANAGER_ID) is None:
            session.add(
                Farmer(
                    id=DEMO_MANAGER_ID, nama="Bu Rahma", peran="pengurus", kelompok=1
                )
            )
        if demo and extended_samples:
            from .sample_records import load_extended_records

            load_extended_records(session)
        session.commit()


def seed(session, demo):
    session.add(Farmer(id=1, nama="Pak Sinta", peran="petani", kelompok=1))
    session.add(Field(id=1, nama="Blok B-2", kelompok=1))
    session.flush()
    anchor = min(today(), date(2026, 11, 28))

    def day(offset):
        return anchor + timedelta(days=offset)

    def stamp(offset):
        return datetime.combine(day(offset), datetime.min.time()).replace(hour=3)

    session.add(
        Cultivation(
            id=1, id_petani=1, id_lahan=1, komoditas="Tomat", tanggal_tanam=day(-88)
        )
    )
    session.flush()
    if not demo:
        return
    plan = Plan(
        id_tanam=1,
        tanggal_target=day(-3),
        jumlah_target=Decimal(100),
        id_satuan=1,
        versi=2,
        created_at=stamp(-23),
        created_by=1,
    )
    session.add(plan)
    session.flush()
    review = Review(
        id_rencana=plan.id,
        keputusan="revisi",
        status_analitik="insufficient_data",
        created_at=stamp(-9),
        created_by=1,
    )
    session.add(review)
    session.flush()
    session.add(
        Revision(
            id_rencana=plan.id,
            id_tinjauan=review.id,
            tanggal_target_lama=day(-3),
            tanggal_target_baru=day(-3),
            jumlah_target_lama=Decimal(100),
            jumlah_target_baru=Decimal(90),
            alasan="Sebagian tanaman terganggu",
            created_at=stamp(-9),
            created_by=1,
        )
    )
    session.add(
        Observation(
            id_tanam=1,
            tanggal_pengamatan=day(-10),
            id_kategori=1,
            sebaran="sebagian",
            catatan="Daun bagian bawah tanaman.",
            created_at=stamp(-10),
            created_by=1,
        )
    )
    linked = Harvest(
        id_rencana=plan.id,
        tanggal_panen=day(-3),
        jumlah_aktual=Decimal(37),
        created_at=stamp(-3),
        created_by=1,
    )
    session.add(
        Harvest(
            id_rencana=plan.id,
            tanggal_panen=day(-7),
            jumlah_aktual=Decimal(50),
            created_at=stamp(-7),
            created_by=1,
        )
    )
    session.add(linked)
    session.flush()
    pruning = Residue(
        id_tanam=1,
        asal="pemangkasan",
        tanggal_pencatatan=day(-14),
        jenis_bahan="Daun dan cabang",
        kondisi_bahan="segar",
        id_satuan=1,
        jumlah_perkiraan=Decimal(15),
        created_at=stamp(-14),
        created_by=1,
    )
    session.add(pruning)
    session.add(
        Residue(
            id_tanam=1,
            asal="panen",
            id_realisasi=linked.id,
            tanggal_pencatatan=day(-3),
            jenis_bahan="Buah afkir",
            kondisi_bahan="segar",
            id_satuan=1,
            jumlah_perkiraan=Decimal(4),
            created_at=stamp(-3),
            created_by=1,
        )
    )
    session.flush()
    for kind, offset, quantity in (
        ("rencana", -8, "15"),
        ("realisasi", -4, "7"),
        ("realisasi", -2, "5"),
    ):
        session.add(
            Treatment(
                id_residu=pruning.id,
                jenis=kind,
                id_metode=1,
                tanggal=day(offset),
                jumlah=Decimal(quantity),
                tujuan_lokasi="Bak kompos lahan",
                created_at=stamp(offset),
                created_by=1,
            )
        )
