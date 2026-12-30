ALTER TABLE property_valuations
  ADD CONSTRAINT property_valuations_property_date_key UNIQUE (property_id, valuation_date);
