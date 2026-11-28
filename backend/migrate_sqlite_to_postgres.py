from pathlib import Path

from sqlalchemy import create_engine, func, inspect, select, text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.database import Base, engine as postgres_engine
import app.models  # noqa: F401


def migrate_sqlite_to_postgres() -> None:
    source_path = Path(__file__).with_name("placementor.db")
    if not source_path.is_file():
        raise FileNotFoundError(f"SQLite database not found: {source_path}")

    target_url = make_url(settings.DATABASE_URL)
    if target_url.get_backend_name() != "postgresql":
        raise ValueError(
            "DATABASE_URL must point to the Supabase PostgreSQL database."
        )

    sqlite_url = URL.create("sqlite", database=str(source_path))
    sqlite_engine = create_engine(sqlite_url)

    try:
        Base.metadata.create_all(bind=postgres_engine)
        tables = Base.metadata.sorted_tables
        source_tables = set(inspect(sqlite_engine).get_table_names())
        tables_to_copy = [table for table in tables if table.name in source_tables]

        if not tables_to_copy:
            raise RuntimeError(
                "No application tables were found in the SQLite database."
            )

        with postgres_engine.connect() as target_connection:
            populated_tables = [
                table.name
                for table in tables
                if target_connection.scalar(
                    select(func.count()).select_from(table)
                )
            ]
        if populated_tables:
            raise RuntimeError(
                "Migration stopped because the Supabase database is not empty: "
                + ", ".join(populated_tables)
                + ". Use an empty Supabase database to avoid overwriting data."
            )

        copied_counts: dict[str, int] = {}
        with sqlite_engine.connect() as source_connection:
            with postgres_engine.begin() as target_connection:
                for table in tables_to_copy:
                    rows = source_connection.execute(select(table)).mappings().all()
                    if rows:
                        target_connection.execute(
                            table.insert(), [dict(row) for row in rows]
                        )
                    copied_counts[table.name] = len(rows)

                for table in tables_to_copy:
                    actual_count = target_connection.scalar(
                        select(func.count()).select_from(table)
                    )
                    expected_count = copied_counts[table.name]
                    if actual_count != expected_count:
                        raise RuntimeError(
                            f"Row count verification failed for {table.name}: "
                            f"expected {expected_count}, got {actual_count}."
                        )

                for table in tables_to_copy:
                    if "id" not in table.c:
                        continue
                    quoted_table = postgres_engine.dialect.identifier_preparer.quote(
                        table.name
                    )
                    target_connection.execute(
                        text(
                            "SELECT setval("
                            "pg_get_serial_sequence(:table_name, 'id'), "
                            f"COALESCE(MAX(id), 1), "
                            f"MAX(id) IS NOT NULL) FROM {quoted_table}"
                        ),
                        {"table_name": table.name},
                    )

        for table_name, count in copied_counts.items():
            print(f"{table_name}: {count} rows")
        print("SQLite data migration completed.")
    except SQLAlchemyError as exc:
        raise RuntimeError(
            "Database migration failed; no partial data was committed."
        ) from exc
    finally:
        sqlite_engine.dispose()


if __name__ == "__main__":
    migrate_sqlite_to_postgres()
