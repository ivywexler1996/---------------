/*
  # Extend exchange_requests with network and quote metadata

  ## Changes
  - Adds columns to store network names for from/to assets.
  - Adds columns for rate breakdown and quote expiration timestamp.
*/

ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS from_network text;

ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS to_network text;

ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS rate decimal(20, 8);

ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS service_fee decimal(20, 8);

ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS network_fee decimal(20, 8);

ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS quote_expires_at timestamptz;
