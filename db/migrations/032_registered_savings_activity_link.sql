ALTER TABLE investment_contributions
  ADD COLUMN source_activity_id UUID REFERENCES investment_activities(id);

CREATE INDEX investment_contributions_source_activity_idx
  ON investment_contributions(source_activity_id)
  WHERE source_activity_id IS NOT NULL;
