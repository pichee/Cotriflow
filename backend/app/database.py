from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from .config import settings

is_sqlite = settings.database_url.startswith("sqlite")
connect_args = {"check_same_thread": False, "timeout": 15} if is_sqlite else {}

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def _migrar_predicoes_data_previsao_nullable() -> None:
    """No SQLite, permite data_previsao NULL em predicoes aguardando o agendador de sábado."""
    if not is_sqlite:
        return
    with engine.begin() as conn:
        cols = conn.exec_driver_sql("PRAGMA table_info(predicoes)").fetchall()
        # PRAGMA table_info: (cid, name, type, notnull, dflt_value, pk)
        dp_col = next((c for c in cols if c[1] == "data_previsao"), None)
        if dp_col is None or dp_col[3] == 0:
            return
        conn.exec_driver_sql("""
            CREATE TABLE predicoes_tmp (
                id_predicao INTEGER PRIMARY KEY AUTOINCREMENT,
                cliente VARCHAR(160) NOT NULL,
                animal VARCHAR(80),
                quantidade_kg FLOAT,
                data_compra DATETIME NOT NULL,
                dias_previstos INTEGER,
                data_previsao DATETIME,
                data_real DATETIME,
                observacao TEXT
            )
        """)
        conn.exec_driver_sql("""
            INSERT INTO predicoes_tmp (
                id_predicao, cliente, animal, quantidade_kg, data_compra,
                dias_previstos, data_previsao, data_real, observacao
            )
            SELECT
                id_predicao, cliente, animal, quantidade_kg, data_compra,
                dias_previstos, data_previsao, data_real, observacao
            FROM predicoes
        """)
        conn.exec_driver_sql("DROP TABLE predicoes")
        conn.exec_driver_sql("ALTER TABLE predicoes_tmp RENAME TO predicoes")


def init_db() -> None:
    """Cria tabelas e garante que todos os índices declarados existam no banco atual."""
    Base.metadata.create_all(bind=engine)
    _migrar_predicoes_data_previsao_nullable()
    for table in Base.metadata.tables.values():
        for index in table.indexes:
            index.create(bind=engine, checkfirst=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
