-- ==============================================================================
-- Migración 001: Tablas de persistencia y candado para Baileys v7
-- Ópalo Nails Spa (Pereira, Colombia)
-- ==============================================================================

-- 1. Llaves de autenticación Signal / Baileys v7
CREATE TABLE IF NOT EXISTS wa_auth_keys (
    session_id VARCHAR(64) NOT NULL DEFAULT 'opalo_primary',
    key_type VARCHAR(64) NOT NULL,
    key_id VARCHAR(255) NOT NULL,
    value_json TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (session_id, key_type, key_id)
);

CREATE INDEX IF NOT EXISTS idx_wa_auth_keys_session_type
    ON wa_auth_keys (session_id, key_type);

ALTER TABLE wa_auth_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acceso service wa_auth_keys" ON wa_auth_keys;
CREATE POLICY "Acceso service wa_auth_keys" ON wa_auth_keys FOR ALL USING (true) WITH CHECK (true);

-- 2. Candado (lease) de instancia única para evitar bucles 440 en Render
CREATE TABLE IF NOT EXISTS wa_instance_lock (
    lock_key VARCHAR(64) PRIMARY KEY,
    owner_id VARCHAR(128) NOT NULL,
    acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE wa_instance_lock ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acceso service wa_instance_lock" ON wa_instance_lock;
CREATE POLICY "Acceso service wa_instance_lock" ON wa_instance_lock FOR ALL USING (true) WITH CHECK (true);
