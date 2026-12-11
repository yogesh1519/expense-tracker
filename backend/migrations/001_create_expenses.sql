-- Amounts are stored in rupees with 2 decimals (no paise conversion anywhere).
CREATE TABLE expenses (
  id         SERIAL PRIMARY KEY,
  title      VARCHAR(100)  NOT NULL,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  category   VARCHAR(30)   NOT NULL,
  note       VARCHAR(200)  NOT NULL DEFAULT '',
  spent_on   DATE          NOT NULL,
  created_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX expenses_spent_on_idx ON expenses (spent_on DESC);
