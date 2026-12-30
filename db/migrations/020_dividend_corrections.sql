ALTER TABLE investment_dividends
  ADD COLUMN supersedes_dividend_id UUID UNIQUE REFERENCES investment_dividends(id);

CREATE INDEX investment_dividends_supersedes_idx
  ON investment_dividends(supersedes_dividend_id)
  WHERE supersedes_dividend_id IS NOT NULL;
