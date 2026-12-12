import os
import sys
import tempfile
from pathlib import Path

_TEST_DIR = Path(tempfile.mkdtemp(prefix="firstrupee-tests-"))
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{(_TEST_DIR / 'test.db').as_posix()}"
os.environ["AI_PROVIDER"] = "local"
os.environ["FRONTEND_DIST"] = str(_TEST_DIR / "no-dist")

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _database():
    from app.database import initialize_database
    from app.main import seed_demo_venture

    initialize_database()
    seed_demo_venture()
    yield
