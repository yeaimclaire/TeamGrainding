"""Prepare the screenshot-only "alur" database.

It holds only the base identity and cultivation context (Pak Sinta, Tomat,
Blok B-2) created by the existing ``backend.db.seed`` function without demo
records. Every plan, harvest, and residue in this database is then recorded
through the user interface by ``report.spec.ts``.

Usage: python scripts/screenshots/seed_alur.py sqlite:////tmp/alur.sqlite3
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from sqlalchemy.orm import Session  # noqa: E402

from backend.db import Base, make_engine, seed  # noqa: E402


def main(url: str) -> None:
    engine = make_engine(url, "grainding_demo")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        seed(session, demo=False)
        session.commit()
    engine.dispose()


if __name__ == "__main__":
    main(sys.argv[1])
