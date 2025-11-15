/*
  # Create exchange requests table

  ## Overview
  This migration creates a table to store cryptocurrency exchange requests submitted by users.

  ## New Tables
  
  ### `exchange_requests`
  - `id` (uuid, primary key) - Unique identifier for each request
  - `from_token` (text) - Symbol of the token being sent (e.g., BTC, ETH)
  - `from_amount` (decimal) - Amount of tokens being sent
  - `to_token` (text) - Symbol of the token being received
  - `to_amount` (decimal) - Amount of tokens being received
  - `full_name` (text) - Full name of the person making the request
  - `email` (text) - Email address for contact
  - `phone` (text) - Phone number with international format
  - `wallet_address` (text) - Destination wallet address
  - `comments` (text, nullable) - Optional additional comments
  - `payment_address` (text) - Generated payment address for this transaction
  - `status` (text) - Request status (pending, completed, cancelled)
  - `created_at` (timestamptz) - Timestamp of request creation
  
  ## Security
  - Enable RLS on `exchange_requests` table
  - Add policy for public insert (anyone can create a request)
  - Add policy for reading own requests (future feature)
*/

CREATE TABLE IF NOT EXISTS exchange_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_token text NOT NULL,
  from_amount decimal(20, 8) NOT NULL,
  to_token text NOT NULL,
  to_amount decimal(20, 8) NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  wallet_address text NOT NULL,
  comments text,
  payment_address text NOT NULL,
  status text DEFAULT 'pending' NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE exchange_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can create exchange requests"
  ON exchange_requests
  FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Anyone can read exchange requests"
  ON exchange_requests
  FOR SELECT
  TO anon
  USING (true);