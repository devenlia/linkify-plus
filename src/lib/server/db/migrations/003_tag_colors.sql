-- Tags become first-class: they carry a colour and survive without links, so
-- they can be managed on their own instead of only existing as a side effect
-- of the link form.
ALTER TABLE tags ADD COLUMN color TEXT;

-- Existing tags get a spread of the palette rather than all the same colour.
UPDATE tags SET color = CASE id % 10
	WHEN 0 THEN '#ef4444'
	WHEN 1 THEN '#f97316'
	WHEN 2 THEN '#eab308'
	WHEN 3 THEN '#22c55e'
	WHEN 4 THEN '#14b8a6'
	WHEN 5 THEN '#06b6d4'
	WHEN 6 THEN '#3b82f6'
	WHEN 7 THEN '#8b5cf6'
	WHEN 8 THEN '#d946ef'
	ELSE '#ec4899'
END;
