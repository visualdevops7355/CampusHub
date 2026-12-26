ALTER TABLE ledger ADD COLUMN checkout TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX ledger_checkout ON ledger(checkout);
