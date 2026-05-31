import json
import os

import asyncpg

_pool: asyncpg.Pool | None = None


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        raise RuntimeError("DB pool not initialized. Call init_db() first.")
    return _pool


async def init_db() -> None:
    global _pool
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise ValueError("DATABASE_URL environment variable is not set")
    _pool = await asyncpg.create_pool(dsn=database_url, min_size=1, max_size=10)
    await init_tables()


async def close_db() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


async def init_tables() -> None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id            SERIAL PRIMARY KEY,
                email         TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at    TIMESTAMPTZ DEFAULT NOW()
            )
        """)
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS analyses (
                id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id           INTEGER REFERENCES users(id),
                resource_group    TEXT,
                resources_scanned INT,
                issues_found      INT,
                estimated_savings TEXT,
                analysis_result   JSONB,
                status            TEXT DEFAULT 'pending',
                created_at        TIMESTAMPTZ DEFAULT NOW()
            )
        """)


async def save_analysis(
    analysis_id: str,
    resource_group: str,
    resources_scanned: int,
    issues_found: int,
    estimated_savings: str,
    analysis_result: dict,
    status: str = "complete",
    user_id: int | None = None,
) -> None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO analyses
                (id, user_id, resource_group, resources_scanned, issues_found,
                 estimated_savings, analysis_result, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
            ON CONFLICT (id) DO UPDATE SET
                status            = EXCLUDED.status,
                resources_scanned = EXCLUDED.resources_scanned,
                issues_found      = EXCLUDED.issues_found,
                estimated_savings = EXCLUDED.estimated_savings,
                analysis_result   = EXCLUDED.analysis_result
            """,
            analysis_id,
            user_id,
            resource_group,
            resources_scanned,
            issues_found,
            estimated_savings,
            json.dumps(analysis_result),
            status,
        )


async def save_analysis_error(analysis_id: str, error_message: str) -> None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute(
            """
            INSERT INTO analyses (id, status, analysis_result)
            VALUES ($1, 'error', $2::jsonb)
            ON CONFLICT (id) DO UPDATE SET
                status          = 'error',
                analysis_result = EXCLUDED.analysis_result
            """,
            analysis_id,
            json.dumps({"error": error_message}),
        )


async def get_history(user_id: int | None = None) -> list[dict]:
    pool = await get_pool()
    async with pool.acquire() as conn:
        if user_id is not None:
            rows = await conn.fetch("""
                SELECT id::text, user_id, resource_group, resources_scanned,
                       issues_found, estimated_savings, analysis_result, status, created_at
                FROM analyses WHERE user_id = $1
                ORDER BY created_at DESC
            """, user_id)
        else:
            rows = await conn.fetch("""
                SELECT id::text, user_id, resource_group, resources_scanned,
                       issues_found, estimated_savings, analysis_result, status, created_at
                FROM analyses ORDER BY created_at DESC
            """)
    return [dict(row) for row in rows]


async def get_analysis_by_id(analysis_id: str) -> dict | None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow("""
            SELECT id::text, user_id, resource_group, resources_scanned,
                   issues_found, estimated_savings, analysis_result, status, created_at
            FROM analyses WHERE id = $1
        """, analysis_id)
    return dict(row) if row else None


async def get_user_by_email(email: str) -> dict | None:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, email, password_hash FROM users WHERE email = $1", email
        )
    return dict(row) if row else None


async def create_user(email: str, password_hash: str) -> dict:
    pool = await get_pool()
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email",
            email, password_hash,
        )
    return dict(row)
