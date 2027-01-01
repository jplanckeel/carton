DB ?= postgres://carton:carton@127.0.0.1:5433
export DATABASE_URL ?= $(DB)/carton

.DEFAULT_GOAL := help
.PHONY: help install db dev api web demo check test e2e build icons

help: ## Affiche cette aide
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

install: ## Installe les dépendances
	cd api && npm ci
	cd web && npm ci

db: ## Démarre PostgreSQL en local (port 5433)
	docker compose -f docker-compose.dev.yml up -d --wait

dev: db ## Lance l'API et l'app avec rechargement, sur http://localhost:5173
	@trap 'kill 0' INT TERM EXIT; $(MAKE) api & $(MAKE) web & wait

api:
	cd api && APP_ENV=dev PORT=8080 BASE_URL=http://localhost:5173 npm run dev

web:
	cd web && npm run dev

demo: db ## Remplit la base avec une soirée fictive
	cd api && APP_ENV=dev BASE_URL=http://localhost:5173 npm run demo

check: ## Vérifie le format, les types et les règles
	cd api && npm run check
	cd web && npm run check

test: db ## Lance les tests de l'API et de l'app
	cd api && TEST_DATABASE_URL=$(DB)/carton_test npm test
	cd web && npm test

e2e: db ## Joue une soirée entière dans un navigateur
	cd web && npm run build && npx playwright install chromium
	./scripts/e2e.sh $(DB)/carton_e2e

build: ## Construit l'image Docker
	docker build -t carton .

icons: ## Redessine le logo et les icônes
	python3 brand/generer.py
