-- Remembers why a favicon lookup failed, so the UI can explain it instead of
-- silently showing no icon, and so a cert failure can be retried once the
-- operator enables LINKIFY_INSECURE_TLS.
ALTER TABLE icons ADD COLUMN error TEXT;
