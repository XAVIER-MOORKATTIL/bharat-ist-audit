# Contributing to bharat-ist-audit

Thank you for your interest in contributing to **bharat-ist-audit** — a zero-dependency CLI and SDK for auditing Legal Metrology (Indian Standard Time) Rules, 2026 (G.S.R. 761(E)) compliance.

---

## 📋 Pull Request Guidelines

1. **Branch naming**: Use descriptive branches:
   - `feat/<short-description>` — new features
   - `fix/<short-description>` — bug fixes
   - `docs/<short-description>` — documentation only
   - `refactor/<short-description>` — code restructuring without behavior change
   - `test/<short-description>` — test additions or improvements
   - `ci/<short-description>` — CI/CD pipeline changes

2. **Commit conventions** (Conventional Commits):
   ```
   <type>(<scope>): <subject>

   [optional body]
   [optional footer(s)]
   ```
   Types: `feat`, `fix`, `docs`, `refactor`, `test`, `ci`, `chore`, `perf`, `security`

   Examples:
   - `feat(system-audit): add chrony path detection for RHEL 9`
   - `fix(cli): handle missing --report argument gracefully`
   - `docs(readme): add CI matrix badges and SBOM badge`
   - `test(ntp): add NTP packet parser fuzz cases`

3. **Before submitting a PR**:
   - Run `npm test` locally — all tests must pass (zero tolerance for failures)
   - Ensure zero runtime dependencies (`npm ls --depth=0` should show empty `dependencies`)
   - Add tests for any new functionality
   - Update TypeScript types (`index.d.ts`) if public API changes
   - Keep changes focused; one logical change per PR

4. **Code style**:
   - ES2022+ syntax, no transpilation
   - Strict mode (`'use strict'`)
   - Node.js built-ins only (`node:crypto`, `node:fs`, etc.)
   - No external dependencies — this is a hard constraint
   - 2-space indentation, no semicolons where optional (existing style)

---

## 🧪 Local Test Instructions

```bash
# Install (no dependencies, but required for npm scripts)
npm ci

# Run full test suite
npm test

# Run specific test file
node --test test/core.test.js

# Run with verbose output
node --test --test-reporter=spec test/

# Watch mode (requires Node 20+)
node --watch --test test/
```

Test suite covers:
- Core timestamp formatting/validation (`core.test.js`)
- System audit parsers & classification (`system-audit.test.js`)
- CLI commands (`cli.test.js`)
- Middleware & HTML dossier generation (`middleware-report.test.js`)

---

## 🔒 Security & Supply Chain

- **Zero runtime dependencies** is a non-negotiable invariant
- All cryptographic operations use Node.js built-in `crypto` module
- SBOM generated via `@cyclonedx/bom` in CI (dev dependency only)
- Provenance attestation on npm publish (`--provenance`)

See [SECURITY.md](SECURITY.md) for vulnerability disclosure.

---

## 🏷️ Good First Issues

Look for the [`good first issue`](https://github.com/XAVIER-MOORKATTIL/sovereign-chronos/labels/good%20first%20issue) label. Typical starter tasks:

| Issue | Area | Difficulty |
|-------|------|------------|
| RHEL 9 chrony config path edge cases | `lib/system-audit.js` | Easy |
| Windows `w32tm` localization (non-English output) | `lib/system-audit.js` | Medium |
| JSON Schema export for compliance receipts | `lib/report.js` | Medium |
| Additional NTP peer classification (NIC, NavIC) | `lib/ntp.js` | Easy |
| Cross-platform `timedatectl` fallback tests | `test/system-audit.test.js` | Easy |

---

## 📦 Release Process

Maintainers only:

```bash
# 1. Bump version in package.json (semver)
npm version patch|minor|major

# 2. Push tags
git push origin main --tags

# 3. GitHub Actions `release.yml` handles:
#    - CycloneDX SBOM generation
#    - GitHub Release with artifacts
#    - npm publish with --provenance
```

---

## 📞 Contact

**Author**: Xavier Moorkattil  
**Project**: SOVEREIGN-CHRONOS  
**Repository**: https://github.com/XAVIER-MOORKATTIL/sovereign-chronos  
**OpenForge**: https://openforge.gov.in/projects/bharat-ist-audit

---

*Maintained under MIT License — see LICENSE (root of repo).*