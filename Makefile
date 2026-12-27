.PHONY: install dev api web test

install:
	cd backend && uv sync
	cd frontend && npm ci

# Run the API on :8008 and the site on :3000. Ctrl+C stops both.
dev:
	@$(MAKE) -j2 api web

api:
	cd backend && uv run uvicorn app.main:app --reload --port 8008

web:
	cd frontend && npm run dev

test:
	cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest -q
	cd frontend && npm run lint && npm run typecheck && npm test
