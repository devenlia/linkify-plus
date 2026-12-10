-- Dashboard settings moved to a per-browser cookie, with instance defaults
-- from the environment; the old instance-wide values are no longer read.
DELETE FROM settings WHERE key LIKE 'ui.%';
