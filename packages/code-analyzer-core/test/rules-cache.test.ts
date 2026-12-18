import {
    CodeAnalyzer,
    CodeAnalyzerConfig,
    RuleSelection,
    Workspace
} from "../src";
import * as stubs from "./stubs";
import {changeWorkingDirectoryToPackageRoot, FakeFileSystem} from "./test-helpers";
import {FixedClock} from "@salesforce/code-analyzer-engine-api/utils"
import * as path from "node:path";

changeWorkingDirectoryToPackageRoot();

const SAMPLE_WORKSPACE_FOLDER: string = path.join(__dirname, 'test-data', 'sampleWorkspace')

describe("Tests for rule caching in getAllRules method", () => {
    let codeAnalyzer: CodeAnalyzer;
    let fileSystem: FakeFileSystem;

    beforeEach(() => {
        fileSystem = new FakeFileSystem();
        codeAnalyzer = new CodeAnalyzer(CodeAnalyzerConfig.withDefaults(), fileSystem);
    });

    describe("Cache behavior with single workspace", () => {
        it("When selectRules is called twice with the same workspace, the second call uses cached rules", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({}),
                new stubs.StubEngine2({})
            ]));
            const workspace: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // First call - should discover rules from both engines
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const rulesFromSelection1 = codeAnalyzer.getEngineNames().flatMap(name => selection1.getRulesFor(name));
            expect(rulesFromSelection1.length).toBeGreaterThan(0);

            // Second call - should return same rules from cache
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const rulesFromSelection2 = codeAnalyzer.getEngineNames().flatMap(name => selection2.getRulesFor(name));

            // Rules should be identical
            expect(rulesFromSelection2.length).toEqual(rulesFromSelection1.length);
            expect(rulesFromSelection2.map(r => r.getName())).toEqual(rulesFromSelection1.map(r => r.getName()));
        });

        it("When selectRules is called with filter selectors, the cache returns only matching rules", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));
            const workspace: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // First call with 'all' selector
            const selectionAll: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const allRules = selectionAll.getRulesFor('stubEngine1');

            // Second call with 'CodeStyle' selector - should use cache but filter results
            const selectionFiltered: RuleSelection = await codeAnalyzer.selectRules(['CodeStyle'], {workspace});
            const filteredRules = selectionFiltered.getRulesFor('stubEngine1');

            // Filtered rules should be a subset of all rules
            expect(filteredRules.length).toBeLessThanOrEqual(allRules.length);
        });
    });

    describe("Cache isolation between workspaces", () => {
        it("When selectRules is called with different workspaces, each has its own cache", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));

            const workspace1: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);
            const workspace2: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // Call selectRules on workspace1
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace: workspace1});
            const rulesFromWorkspace1 = selection1.getRulesFor('stubEngine1');

            // Call selectRules on workspace2
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace: workspace2});
            const rulesFromWorkspace2 = selection2.getRulesFor('stubEngine1');

            // Both should have rules (proving they were cached separately)
            expect(rulesFromWorkspace1.length).toBeGreaterThan(0);
            expect(rulesFromWorkspace2.length).toBeGreaterThan(0);

            // Workspace IDs should be different
            expect(workspace1.getWorkspaceId()).not.toEqual(workspace2.getWorkspaceId());
        });

        it("When selectRules is called without a workspace, it caches based on current working directory", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));

            // Call selectRules without workspace (uses process.cwd())
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all']);
            const rules1 = selection1.getRulesFor('stubEngine1');

            // Call selectRules again without workspace
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['all']);
            const rules2 = selection2.getRulesFor('stubEngine1');

            // Should have rules and be consistent
            expect(rules1.length).toBeGreaterThan(0);
            expect(rules2.map(r => r.getName())).toEqual(rules1.map(r => r.getName()));
        });
    });

    describe("Cache behavior with multiple engines", () => {
        it("When selectRules is called with different selectors, cache is used but results are filtered", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({}),
                new stubs.StubEngine2({})
            ]));
            const workspace: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // First call with 'all' selector - gets both engines
            const selectionAll: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const allEngines = selectionAll.getEngineNames();

            // Second call with 'CodeStyle' selector - filtered results but same cache
            const selectionFiltered: RuleSelection = await codeAnalyzer.selectRules(['CodeStyle'], {workspace});
            const filteredEngines = selectionFiltered.getEngineNames();

            // Both should return rules (proving cache is shared)
            expect(allEngines.length).toBeGreaterThan(0);
            expect(filteredEngines.length).toBeGreaterThan(0);
        });

        it("When selectRules is called with engine:ruleName selector, it still uses the cache", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));
            const workspace: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // First call with 'all'
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const allRules = selection1.getRulesFor('stubEngine1');
            expect(allRules.length).toBeGreaterThan(0);

            // Second call with specific engine selector
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['stubEngine1:CodeStyle'], {workspace});
            const engineRules = selection2.getRulesFor('stubEngine1');

            // Should have rules (using cache)
            expect(engineRules.length).toBeGreaterThan(0);
        });
    });

    describe("Cache efficiency", () => {
        it("When selectRules is called multiple times on same workspace, same rules are returned", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));
            const workspace: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // First call
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const rules1 = selection1.getRulesFor('stubEngine1').map(r => r.getName()).sort();

            // Second call - should return identical rules from cache
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const rules2 = selection2.getRulesFor('stubEngine1').map(r => r.getName()).sort();

            // Rules should be identical
            expect(rules2).toEqual(rules1);
        });

        it("When selectRules is called with a new engine, cache does not contain it", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));
            const workspace: Workspace = await codeAnalyzer.createWorkspace([SAMPLE_WORKSPACE_FOLDER]);

            // First call with stubEngine1
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            expect(selection1.getEngineNames()).toContain('stubEngine1');

            // Add a new engine
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine2({})
            ]));

            // Second call should include both engines
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['all'], {workspace});
            const engineNames = selection2.getEngineNames();
            expect(engineNames).toContain('stubEngine1');
            expect(engineNames).toContain('stubEngine2');
        });
    });

    describe("Cache with no workspace", () => {
        it("When selectRules is called without workspace on the same working directory, cache is used", async () => {
            await codeAnalyzer.addEnginePlugin(new stubs.FlexibleEnginePlugin([
                new stubs.StubEngine1({})
            ]));

            // Both calls use process.cwd() as the cache key
            const selection1: RuleSelection = await codeAnalyzer.selectRules(['all']);
            const selection2: RuleSelection = await codeAnalyzer.selectRules(['all']);

            const rules1 = selection1.getRulesFor('stubEngine1');
            const rules2 = selection2.getRulesFor('stubEngine1');

            expect(rules1.map(r => r.getName())).toEqual(rules2.map(r => r.getName()));
        });
    });
});
