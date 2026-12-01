-- The infra page (#6803): each deploy keeps the stack graph it shipped (`rustybuns infra --json`),
-- so the page shows a stage's Workers, D1/R2/KV/DO and service bindings as they went out.
ALTER TABLE deploys ADD COLUMN infra TEXT;
