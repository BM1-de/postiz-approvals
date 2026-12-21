-- Retain all audit data. Run in a transaction before disconnecting the service.
SET LOCAL lock_timeout='5s';
DROP TRIGGER IF EXISTS postiz_approval_queue ON public."Post";
DROP TRIGGER IF EXISTS postiz_approval_comment ON public."Comments";
