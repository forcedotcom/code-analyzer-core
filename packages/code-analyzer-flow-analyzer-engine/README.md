# Flow Analyzer Engine

Salesforce Code Analyzer engine named `flow-analyzer`. It sends local `.flow` / `.flow-meta.xml` files to an org-backed Connect API and maps findings back onto the original XML.

Analyze POST: `/services/data/vXX.X/flowbuilder/flow-analyzer/analysis/metadata-archive` (`multipart/form-data` ZIP in `fileData`).

This package does **not** replace the local Python `flow` engine.

## Configuration

```yaml
engines:
  flow-analyzer:
    target_org: myOrg
```

`vXX.X` is the target org's API version, but never lower than 68.0, the first version with the Flow Analyzer endpoints. To pin a version, set `api_version` (for example `api_version: "69.0"`).

When `flow-analyzer` is explicitly selected in the CLI, it uses `--target-org` first, then the engine's `target_org` setting, then the Salesforce CLI default org. If no org can be resolved, Flow Analyzer reports a setup error and the other selected engines continue. Programmatic callers create the plugin with `createEnginePlugin()` and can supply `target_org` to override the Salesforce CLI default org.

## Commands

```
sf code-analyzer run --rule-selector flow-analyzer --target-org myOrg
sf code-analyzer rules --rule-selector flow-analyzer --target-org myOrg
```

To select one Flow Analyzer rule, qualify its name with the engine, for example

```
sf code-analyzer run --rule-selector flow-analyzer:HARDCODED_ID --target-org myOrg
```
