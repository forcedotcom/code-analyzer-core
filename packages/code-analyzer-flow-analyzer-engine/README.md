# Flow Analyzer Engine

## Overview

Flow Analyzer is a unified framework that brings Flow best practice rules into the Salesforce ecosystem. It integrates with **Salesforce Code Analyzer**, providing a single source of truth for Flow quality rules accessible across multiple development interfaces: Salesforce CLI, VS Code, and GitHub Actions. This engine enables Flow analysis as part of your unified code quality scanning experience, alongside other engines like PMD, ESLint, and RetireJS.

## About This Package

This package implements the `flow-analyzer` engine for Salesforce Code Analyzer. It sends local `.flow` / `.flow-meta.xml` files to an org-backed Connect API and maps findings back onto the original XML.

**Technical Details:**
- Analyze endpoint: `POST /services/data/vXX.X/flowbuilder/flow-analyzer/analysis/metadata-archive` (`multipart/form-data` ZIP in `fileData`)
- This package does **not** replace the local Python `flow` engine

## Opt-in Requirement

Flow Analyzer rules are **opt-in only**. They are excluded from default runs and from broad selectors like `Recommended`, `all`, and severity-based selectors. You must explicitly select the engine to use Flow Analyzer:

```
sf code-analyzer run --rule-selector flow-analyzer
```

## Configuration

```yaml
engines:
  flow-analyzer:
    target_org: flow-analyzer-org
    api_version: "68.0"
```

### Configuration Options

| Option | Type | Required | Default | Description |
|--------|------|----------|---------|-------------|
| `target_org` | string | No | Salesforce CLI default | Target org for analysis. Falls back to `--target-org` CLI flag, then engine setting, then CLI default. |
| `api_version` | string | No | Org's API version | Salesforce REST API version (format: `XX.0`). Must be **68.0 or higher**. The minimum supported version is **68.0**, the first version with Flow Analyzer endpoints. |
| `api_timeout_ms` | number | No | `300000` | Request timeout in milliseconds. Must be positive. |
| `rules_path` | string | No | `/flowbuilder/flow-analyzer/rules` | Custom endpoint for fetching available rules. |
| `analyze_path` | string | No | `/flowbuilder/flow-analyzer/analysis/metadata-archive` | Custom endpoint for analysis requests. |
| `max_file_count` | number | No | `100` | Maximum number of `.flow` files to include per batch. Must be positive. |
| `max_file_bytes` | number | No | `1048576` (1 MB) | Maximum size in bytes for individual `.flow` files. Must be positive. |
| `max_payload_bytes` | number | No | `10485760` (10 MB) | Maximum size in bytes for the ZIP archive payload. Must be positive. |

### API Version Enforcement

- **Minimum API Version: 68.0** — Requests to orgs with lower API versions will fail with a configuration error.
- **If `api_version` is specified**, it must be in format `XX.0` and cannot be lower than 68.0.
- **If `api_version` is not specified**, Flow Analyzer uses the target org's API version, but enforces the 68.0 floor—requests never use versions below 68.0.

## Commands

### Run Flow Analyzer with Default Settings

Explicitly select the engine:

```bash
sf code-analyzer run --rule-selector flow-analyzer --target-org flow-analyzer-org
```

### View Available Flow Analyzer Rules

```bash
sf code-analyzer rules --rule-selector flow-analyzer --target-org flow-analyzer-org
```

### Run a Single Flow Analyzer Rule

Qualify the rule name with the engine:

```bash
sf code-analyzer run --rule-selector flow-analyzer:HARDCODED_ID --target-org flow-analyzer-org
```

### Pin to a Specific API Version

```yaml
engines:
  flow-analyzer:
    target_org: flow-analyzer-org
    api_version: "69.0"
```

Then run:

```bash
sf code-analyzer run --rule-selector flow-analyzer
```

### Configure Larger Payloads for Bulk Analysis

```yaml
engines:
  flow-analyzer:
    target_org: flow-analyzer-org
    max_file_count: 200
    max_payload_bytes: 20971520  # 20 MB
```

## Org Resolution

Flow Analyzer resolves the target org in this order:

1. `--target-org` CLI flag (highest priority)
2. Engine's `target_org` configuration setting
3. Salesforce CLI default org
4. If no org can be resolved, Flow Analyzer reports a setup error and other selected engines continue

Programmatic callers can pass `target_org` to `createEnginePlugin()` to override the Salesforce CLI default org.
