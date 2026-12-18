import { LogLevel, SeverityLevel } from '@salesforce/code-analyzer-engine-api';
import { FlowAnalyzerApiClient } from '../src/services/FlowAnalyzerApiClient';
import { FlowAnalyzerAuthService } from '../src/services/FlowAnalyzerAuthService';
import { FlowAnalyzerHttpError, FlowAnalyzerTimeoutError } from '../src/FlowAnalyzerError';
import { getMessage } from '../src/messages';
import { CollectedFlowFile } from '../src/types';

describe('FlowAnalyzerApiClient', () => {
    let token = 'token';
    const refreshAccessToken = jest.fn(async () => { token = 'fresh-token'; });
    const authService = {
        getAccessToken: () => token,
        refreshAccessToken,
        getInstanceUrl: () => 'https://example.my.salesforce.com',
        getApiVersion: () => orgApiVersion
    } as unknown as FlowAnalyzerAuthService;
    let orgApiVersion: string | undefined;

    beforeEach(() => {
        orgApiVersion = '68.0';
    });

    const sampleFiles: CollectedFlowFile[] = [{
        absolutePath: '/tmp/a.flow-meta.xml',
        relativeFilePath: 'a.flow-meta.xml',
        content: '<Flow></Flow>'
    }];

    function createClient(fetchImpl: typeof fetch, apiVersion?: string, emitLogEvent = jest.fn()): FlowAnalyzerApiClient {
        return new FlowAnalyzerApiClient(
            authService,
            1000,
            apiVersion,
            '/flowbuilder/flow-analyzer/rules',
            '/flowbuilder/flow-analyzer/analysis/metadata-archive',
            emitLogEvent,
            fetchImpl
        );
    }

    it('maps the listFlowAnalyzerRules catalog contract', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({
                rules: [{
                    id: 'MISSING_FLOW_DESCRIPTION',
                    name: 'Localized rule',
                    category: { id: 'DOCUMENTATION_AND_NAMING_STANDARDS', label: 'Docs' },
                    defaultSeverity: 'INFO',
                    effectiveSeverity: 'ERROR',
                    enabled: true
                }]
            })
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules[0]).toEqual({
            name: 'MISSING_FLOW_DESCRIPTION',
            severityLevel: SeverityLevel.High,
            tags: ['flow-analyzer'],
            description: 'Localized rule',
            resourceUrls: []
        });
        expect(fetchImpl.mock.calls[0][0]).toContain('/flowbuilder/flow-analyzer/rules');
    });

    it('rejects duplicate catalog rule IDs during rule discovery', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ rules: [{ id: 'R1' }, { id: 'R1' }] })
        });
        await expect(createClient(fetchImpl).describeRules()).rejects.toThrow(getMessage('CatalogMalformed'));
    });

    it('maps a top-level catalog array and numeric severity', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify([{ name: 'R2', severityLevel: 4 }])
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules[0].severityLevel).toEqual(SeverityLevel.Low);
        expect(rules[0].tags).toEqual(['flow-analyzer']);
    });

    it('maps ERROR/WARNING/INFO severities from the analyzer contract', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify([
                { ruleId: 'R-ERR', severity: 'ERROR' },
                { ruleId: 'R-WARN', severity: 'WARNING' },
                { ruleId: 'R-INFO', severity: 'INFO', category: 'Performance' }
            ])
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules[0].name).toEqual('R-ERR');
        expect(rules[0].severityLevel).toEqual(SeverityLevel.High);
        expect(rules[1].severityLevel).toEqual(SeverityLevel.Moderate);
        expect(rules[2].severityLevel).toEqual(SeverityLevel.Info);
        expect(rules[2].tags).toEqual(['flow-analyzer']);
    });

    it('only includes the opt-in tag, ignoring API catalog tags', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify([
                { name: 'R1', tags: ['Recommended', 'Performance'] },
                { name: 'R2', tags: ['recommended', 'Security'] },
                { name: 'R3', tags: ['RECOMMENDED', 'BestPractice'] },
                { name: 'R4', tags: ['Performance'] }
            ])
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        // All flow-analyzer rules have only the opt-in tag, no other tags from the API
        expect(rules[0].tags).toEqual(['flow-analyzer']);
        expect(rules[1].tags).toEqual(['flow-analyzer']);
        expect(rules[2].tags).toEqual(['flow-analyzer']);
        expect(rules[3].tags).toEqual(['flow-analyzer']);
    });

    it('fails on a malformed catalog', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ unexpected: true })
        });
        await expect(createClient(fetchImpl as unknown as typeof fetch).describeRules())
            .rejects.toThrow(getMessage('CatalogMalformed'));
    });

    async function requestedUrl(apiVersion: string | undefined, orgVersion: string | undefined): Promise<string> {
        orgApiVersion = orgVersion;
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ rules: [] })
        });
        await createClient(fetchImpl as unknown as typeof fetch, apiVersion).describeRules();
        return fetchImpl.mock.calls[0][0];
    }

    it('uses the org api version when it is newer than the minimum and api_version is not configured', async () => {
        expect(await requestedUrl(undefined, '69.0')).toEqual(
            'https://example.my.salesforce.com/services/data/v69.0/flowbuilder/flow-analyzer/rules');
    });

    it('never goes below the minimum api version when the org connection is older', async () => {
        expect(await requestedUrl(undefined, '60.0')).toContain('/services/data/v68.0/');
    });

    it('uses the minimum api version when the org connection reports none', async () => {
        expect(await requestedUrl(undefined, undefined)).toContain('/services/data/v68.0/');
    });

    it('always honors an explicitly configured api_version', async () => {
        expect(await requestedUrl('68.0', '69.0')).toContain('/services/data/v68.0/');
        expect(await requestedUrl('70.0', '60.0')).toContain('/services/data/v70.0/');
    });

    it('posts a multipart ZIP to the metadata-archive endpoint', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({
                flowAnalyses: [{
                    relativeFilePath: 'a.flow-meta.xml',
                    findings: [{
                        ruleId: 'R1',
                        ruleName: 'R1',
                        message: 'm',
                        elementApiName: 'n'
                    }]
                }]
            })
        });
        const findings = await createClient(fetchImpl as unknown as typeof fetch).analyze(sampleFiles);
        expect(findings).toHaveLength(1);
        expect(findings[0].relativeFilePath).toEqual('a.flow-meta.xml');
        expect(fetchImpl).toHaveBeenCalledTimes(1);
        const [url, options] = fetchImpl.mock.calls[0];
        expect(url).toContain('/flowbuilder/flow-analyzer/analysis/metadata-archive');
        expect(options.method).toEqual('POST');
        expect(Buffer.isBuffer(options.body)).toBe(true);
        expect(options.headers['content-type']).toMatch(/multipart\/form-data/);
    });

    it('logs a flow parse error and returns findings from other flows', async () => {
        const failedFile = sampleFiles[0];
        const validFile = { ...failedFile, absolutePath: '/tmp/b.flow-meta.xml', relativeFilePath: 'b.flow-meta.xml' };
        const parseError = 'The developer name &quot;Update_Triggering_Account&quot; is duplicated.';
        const finding = { ruleId: 'R1', message: 'Valid finding', elementApiName: 'Example' };
        const fetchImpl: typeof fetch = async () => Response.json({
            flowAnalyses: [
                { relativeFilePath: failedFile.relativeFilePath, parseError },
                { relativeFilePath: validFile.relativeFilePath, parseError: null, findings: [finding] }
            ]
        });
        const emitLogEvent = jest.fn();
        const client = createClient(fetchImpl, undefined, emitLogEvent);

        expect(await client.analyze([failedFile, validFile])).toEqual([
            { ...finding, ruleName: 'R1', relativeFilePath: validFile.relativeFilePath }
        ]);
        expect(emitLogEvent.mock.calls.filter(([level]) => level === LogLevel.Error)).toEqual([[
            LogLevel.Error,
            `Flow Analyzer couldn't parse '${failedFile.relativeFilePath}'.\nThe developer name "Update_Triggering_Account" is duplicated.`
        ]]);
    });

    it('includes ruleSelection.rules when provided and omits categories', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ flowAnalyses: [] })
        });
        await createClient(fetchImpl as unknown as typeof fetch).analyze(sampleFiles, { rules: ['UnusedVariable'] });
        const body = fetchImpl.mock.calls[0][1].body as Buffer;
        expect(body.toString('utf8')).toContain('ruleSelection');
        expect(body.toString('utf8')).toContain('UnusedVariable');
        expect(body.toString('utf8')).not.toContain('categories');
    });

    beforeEach(() => {
        token = 'token';
        refreshAccessToken.mockClear();
    });

    it('refreshes the access token and retries once on a 401', async () => {
        const fetchImpl = jest.fn()
            .mockResolvedValueOnce({ ok: false, status: 401, text: async () => 'expired' })
            .mockResolvedValueOnce({ ok: true, status: 200, text: async () => JSON.stringify({ rules: [{ name: 'A' }] }) });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules).toHaveLength(1);
        expect(refreshAccessToken).toHaveBeenCalledTimes(1);
        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer token');
        expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe('Bearer fresh-token');
    });

    it('surfaces HTTP failures', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: false,
            status: 401,
            text: async () => 'nope'
        });
        const rejection = createClient(fetchImpl as unknown as typeof fetch).describeRules();
        await expect(rejection).rejects.toBeInstanceOf(FlowAnalyzerHttpError);
        await expect(rejection).rejects.toMatchObject({status: 401, message: expect.stringContaining('HTTP 401')});
        expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    });

    it('reports the configured request deadline as a timeout', async () => {
        jest.useFakeTimers();
        try {
            const fetchImpl: typeof fetch = (_url, init) => new Promise((_resolve, reject) => {
                const signal = init?.signal;
                signal?.addEventListener('abort', () => reject(signal.reason), {once: true});
            });
            const assertion = expect(createClient(fetchImpl).describeRules()).rejects.toBeInstanceOf(FlowAnalyzerTimeoutError);
            await jest.advanceTimersByTimeAsync(1000);
            await assertion;
        } finally {
            jest.useRealTimers();
        }
    });

    it('reports an Undici connection timeout distinctly from other network errors', async () => {
        const cause = Object.assign(new Error('Connection timed out'), {code: 'UND_ERR_CONNECT_TIMEOUT'});
        const fetchImpl: typeof fetch = async () => { throw new TypeError('fetch failed', {cause}); };
        const rejection = createClient(fetchImpl).analyze(sampleFiles);
        await expect(rejection).rejects.toBeInstanceOf(FlowAnalyzerTimeoutError);
        await expect(rejection).rejects.toThrow('timed out');
    });

    it('wraps network failures from analyze as AnalyzeFailed', async () => {
        const fetchImpl = jest.fn().mockRejectedValue(new Error('socket hang up'));
        await expect(createClient(fetchImpl as unknown as typeof fetch).analyze(sampleFiles))
            .rejects.toThrow(getMessage('AnalyzeFailed', 'socket hang up'));
    });

    it('fails when analyze JSON is not an object with findings', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ nope: true })
        });
        await expect(createClient(fetchImpl as unknown as typeof fetch).analyze(sampleFiles))
            .rejects.toThrow(getMessage('AnalyzeMalformed'));
    });

    it('fails when the catalog JSON is not parseable', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => 'not-json'
        });
        await expect(createClient(fetchImpl as unknown as typeof fetch).describeRules())
            .rejects.toThrow(getMessage('CatalogMalformed'));
    });

    it('fails when a catalog rule is missing a name', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify([{ severityLevel: 2 }])
        });
        await expect(createClient(fetchImpl as unknown as typeof fetch).describeRules())
            .rejects.toThrow(getMessage('CatalogMalformed'));
    });

    it('uses default fetch when no implementation is injected', () => {
        const client = new FlowAnalyzerApiClient(
            authService,
            1000,
            '68.0',
            '/flowbuilder/flow-analyzer/rules',
            '/flowbuilder/flow-analyzer/analysis/metadata-archive'
        );
        expect(client).toBeInstanceOf(FlowAnalyzerApiClient);
    });

    it('only uses opt-in tag regardless of what tags the catalog provides', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify([{ id: 'R1', enabled: true, tags: ['Recommended', 'recommended', 'Custom'] }])
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules[0].tags).toEqual(['flow-analyzer']);
    });

    it('keeps disabled catalog rules and tags them as opt-in only', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify({
                rules: [{
                    id: 'DISABLED_RULE',
                    name: 'Off',
                    effectiveSeverity: 'WARNING',
                    enabled: false,
                    category: { id: 'SECURITY' }
                }]
            })
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules[0].name).toEqual('DISABLED_RULE');
        expect(rules[0].tags).toEqual(['flow-analyzer']);
        expect(rules[0].severityLevel).toEqual(SeverityLevel.Moderate);
    });

    it('defaults unknown severity strings to Moderate', async () => {
        const fetchImpl = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            text: async () => JSON.stringify([{ name: 'R3', severityLevel: 'nope' }])
        });
        const rules = await createClient(fetchImpl as unknown as typeof fetch).describeRules();
        expect(rules[0].severityLevel).toEqual(SeverityLevel.Moderate);
    });

    describe('HTTP error messages', () => {
        const failWith = (status: number, body: string) => jest.fn().mockResolvedValue({
            ok: false,
            status,
            text: async () => body
        });

        it('shows only the message of a Salesforce JSON error', async () => {
            const fetchImpl = failWith(404, '[{"errorCode":"NOT_FOUND","message":"The requested resource does not exist"}]');
            const rejection = createClient(fetchImpl as unknown as typeof fetch).describeRules();
            await expect(rejection)
                .rejects.toThrow(/The server returned HTTP 404: The requested resource does not exist$/);
            await expect(rejection).rejects.toHaveProperty('stack', undefined);
        });

        it('replaces an HTML error page by its title instead of dumping the markup', async () => {
            const fetchImpl = failWith(503, '<!DOCTYPE html>\n<html><head><title>Error</title></head><body><p>lots of markup</p></body></html>');
            const rejection = createClient(fetchImpl as unknown as typeof fetch).describeRules();
            await expect(rejection).rejects.toThrow(/The server returned HTTP 503: The server returned an HTML page .* 'Error'/);
            await expect(rejection).rejects.not.toThrow(/<html|markup/);
        });

        it('truncates a long plain-text error body', async () => {
            const fetchImpl = failWith(500, 'x'.repeat(1000));
            await expect(createClient(fetchImpl as unknown as typeof fetch).describeRules())
                .rejects.toThrow(/HTTP 500: x{300}\.\.\.$/);
        });
    });
});
