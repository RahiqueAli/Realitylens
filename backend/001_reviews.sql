CREATE TABLE IF NOT EXISTS public.review_spaces (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  reviews jsonb NOT NULL CHECK (jsonb_typeof(reviews) = 'object' AND octet_length(reviews::text) <= 524288),
  updated_at timestamptz NOT NULL DEFAULT now()
);
