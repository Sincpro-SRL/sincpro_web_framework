.DEFAULT_GOAL := help

# In the order they depend on each other: web-framework is made over client-framework.
PACKAGES := packages/client-framework packages/web-framework

help:
	@echo "Usage: make <target> — in every package, or make -C packages/<one> <target> in one"
	@echo ""
	@echo "  prepare-environment  pre-commit + yarn"
	@echo "  init            prepare-environment + yarn install, for the whole repository"
	@echo "  format          eslint --fix + prettier, then typecheck"
	@echo "  lint            eslint"
	@echo "  typecheck       tsc --noEmit"
	@echo "  doctor          the rules tsc does not catch"
	@echo "  test            every package's tests"
	@echo "  verify-format   format + lint + doctor, then fail if the tree is dirty (CI)"
	@echo "  build           compile each into its dist/"
	@echo "  dev             Storybook of web-framework on :6008"
	@echo "  update-version  VERSION=x.y.z — release pipeline only, never by hand"
	@echo "  publish         build + publish each to NPM (release pipeline)"
	@echo "  clean           remove what is built and installed"

prepare-environment:
	@pipx install pre-commit
	@pipx ensurepath
	@pre-commit install
	@command -v yarn > /dev/null || npm install -g yarn

init: prepare-environment
	@echo "Installing Node.js dependencies for the whole repository..."
	@yarn install

typecheck lint doctor test build:
	@for package in $(PACKAGES); do $(MAKE) --no-print-directory -C $$package $@ || exit 1; done

format:
	@npx prettier --experimental-cli --write "*.{md,json}" ".github/**/*.{yaml,yml}" --ignore-unknown
	@for package in $(PACKAGES); do $(MAKE) --no-print-directory -C $$package format || exit 1; done

verify-format: format lint doctor
	@if ! git diff --quiet; then \
	  echo >&2 "✘ Formatting changed files. Please add them to the commit."; \
	  git --no-pager diff --name-only HEAD -- >&2; \
	  exit 1; \
	fi
	@echo "✓ Format verification passed"

dev:
	@$(MAKE) --no-print-directory -C packages/web-framework dev

# One version for all of them: the shared pipeline (`Sincpro-SRL/.github`) reads ONE from the
# release's tag and calls this once, at the root. So every package goes out with the same number,
# whether or not its own code changed, and what an application installs always matches.
update-version:
ifndef VERSION
	$(error VERSION is required. Usage: make update-version VERSION=1.2.3)
endif
	@for package in $(PACKAGES); do $(MAKE) --no-print-directory -C $$package update-version VERSION=$(VERSION) || exit 1; done

publish:
	@for package in $(PACKAGES); do $(MAKE) --no-print-directory -C $$package publish || exit 1; done

deploy:
	@echo "Deploy not applicable for library packages"

clean:
	@for package in $(PACKAGES); do $(MAKE) --no-print-directory -C $$package clean || exit 1; done
	@rm -rf node_modules

.PHONY: help prepare-environment init typecheck lint doctor test build format verify-format dev \
	update-version publish deploy clean
