-- A row's id is unique inside its org, not across every org. The demo orgs all read one snapshot whose ids are a
-- counter (demo-contacts-17), and a visitor's edit copies the row into D1 under that id: with a global key the first
-- demo to touch a row kept it, and every later demo's edit to it was silently dropped. Sync also lets a client pick
-- an id, so any org could take a demo row's id for good. Every query already names the org; now the key does too.
CREATE TABLE companies_new (id TEXT NOT NULL, org_id TEXT NOT NULL, name TEXT NOT NULL, domain TEXT, industry TEXT, size TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, PRIMARY KEY (org_id, id));
INSERT INTO companies_new (id, org_id, name, domain, industry, size, created_at, updated_at, deleted_at)
  SELECT id, org_id, name, domain, industry, size, created_at, updated_at, deleted_at FROM companies;
DROP TABLE companies;
ALTER TABLE companies_new RENAME TO companies;
CREATE INDEX companies_org_updated ON companies (org_id, updated_at);

CREATE TABLE contacts_new (id TEXT NOT NULL, org_id TEXT NOT NULL, first_name TEXT, last_name TEXT, email TEXT, phone TEXT, title TEXT,
  company_id TEXT, owner_user_id TEXT, tags TEXT NOT NULL DEFAULT '[]', notes TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, PRIMARY KEY (org_id, id));
INSERT INTO contacts_new (id, org_id, first_name, last_name, email, phone, title, company_id, owner_user_id, tags, notes, created_at, updated_at, deleted_at)
  SELECT id, org_id, first_name, last_name, email, phone, title, company_id, owner_user_id, tags, notes, created_at, updated_at, deleted_at FROM contacts;
DROP TABLE contacts;
ALTER TABLE contacts_new RENAME TO contacts;
CREATE INDEX contacts_org_updated ON contacts (org_id, updated_at);
CREATE INDEX contacts_org_email ON contacts (org_id, email);
CREATE INDEX contacts_org_company ON contacts (org_id, company_id);

CREATE TABLE deals_new (id TEXT NOT NULL, org_id TEXT NOT NULL, name TEXT NOT NULL, contact_id TEXT, company_id TEXT,
  stage TEXT NOT NULL DEFAULT 'lead', amount_cents INTEGER NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'USD', close_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, PRIMARY KEY (org_id, id));
INSERT INTO deals_new (id, org_id, name, contact_id, company_id, stage, amount_cents, currency, close_at, created_at, updated_at, deleted_at)
  SELECT id, org_id, name, contact_id, company_id, stage, amount_cents, currency, close_at, created_at, updated_at, deleted_at FROM deals;
DROP TABLE deals;
ALTER TABLE deals_new RENAME TO deals;
CREATE INDEX deals_org_updated ON deals (org_id, updated_at);
CREATE INDEX deals_org_stage ON deals (org_id, stage);

CREATE TABLE activities_new (id TEXT NOT NULL, org_id TEXT NOT NULL, type TEXT NOT NULL, contact_id TEXT, deal_id TEXT, body TEXT,
  at INTEGER NOT NULL, actor_user_id TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, PRIMARY KEY (org_id, id));
INSERT INTO activities_new (id, org_id, type, contact_id, deal_id, body, at, actor_user_id, created_at, updated_at, deleted_at)
  SELECT id, org_id, type, contact_id, deal_id, body, at, actor_user_id, created_at, updated_at, deleted_at FROM activities;
DROP TABLE activities;
ALTER TABLE activities_new RENAME TO activities;
CREATE INDEX activities_org_updated ON activities (org_id, updated_at);
CREATE INDEX activities_org_at ON activities (org_id, at);
