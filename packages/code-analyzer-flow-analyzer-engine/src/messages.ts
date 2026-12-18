import { getMessageFromCatalog } from '@salesforce/code-analyzer-engine-api';

const MESSAGE_CATALOG: { [key: string]: string } = {
    ConfigFieldDescription_target_org:
        `Specify the target org alias or username with --target-org. Flow Analyzer runs only when a target org is set, and it doesn't use the default org.`,

    ConfigFieldDescription_api_timeout_ms:
        `Flow Analyzer couldn't finish the scan because it timed out. Increase the timeout in code-analyzer.yml, and run the command again. The default is 300000 milliseconds (5 minutes).`,

    ConfigFieldDescription_api_version:
        `The Salesforce REST API version for Connect API calls must be 68.0 or later. The default is the target org's API version.`,

    ConfigFieldDescription_rules_path:
        `Connect API path for the Flow Analyzer rules catalog. The default is /flowbuilder/flow-analyzer/rules`,

    ConfigFieldDescription_analyze_path:
        `Connect API path for Flow Analyzer analysis. The default is /flowbuilder/flow-analyzer/analysis/metadata-archive.`,

    ConfigFieldDescription_max_file_count:
        `The number of Flow files exceeds the limit of %s per analyze request.`,

    ConfigFieldDescription_max_file_bytes:
        `Flow file size exceeds the limit of %s bytes.`,

    ConfigFieldDescription_max_payload_bytes:
        `Flow Analyzer stops before uploading if the combined size of the selected Flow files in one analysis request exceeds 10485760 bytes (10 MiB)`,

    NoCliTargetOrg:
        `Code Analyzer skipped Flow Analyzer because no target org is set. To run it, set engines.flow-analyzer.target_org in code-analyzer.yml, or add --target-org <alias> to your command.`,

    InvalidApiVersion:
        `'%s' must be an API version, such as 68.0.`,

    ApiVersionBelowMinimum:
        `The value of %s must be 68.0 or later.`,

    ConfigValueMustBePositive:
        `Enter a value greater than 0 for '%s'.`,

    OrgNotFound:
        `Error: We couldn't start the flow-analyzer engine. The org\n\n'<alias>' doesn't exist or isn't authorized.\n\nTo fix this:\n\t1. Check available orgs:sf org list\n\t2. Authenticate the org:    sf org login web --alias <alias>`,

    AuthNotInitialized:
        `Auth service not initialized. Call initialize() first.`,

    AccessTokenUnavailable:
        `Code Analyzer couldn't get an access token for the selected org.`,

    NoFlowFiles:
        `No Flow files were found in the targets. Specify a path that contains Flow files, or change your target directory, and run the command again.`,

    CatalogUnavailable:
        `Code Analyzer skipped Flow Analyzer because the rule catalog could not be retrieved from the target org: %s`,

    AuthenticationFailedRemediation:
        `Verify that you are authenticated to the target org and retry.`,

    AnalyzeFailedRemediation:
        `Confirm that POST /flowbuilder/flow-analyzer/analysis/metadata-archive is available on the target org, and run the command again.`,

    CatalogMalformed:
        `The target org returned the rules catalog in an unexpected format.`,

    AnalyzeFailed:
        `Flow Analyzer couldn't complete the analysis request: %s`,

    AnalyzeMalformed:
        `Flow Analyzer received a malformed analyze response from the target org.`,

    FlowParseError:
        `Flow Analyzer couldn't parse '%s'.`,

    PathNotSubmitted:
        `Flow Analyzer returned a finding for '%s', but that path wasn't included in the analysis.`,

    AbsolutePathRejected:
        `Flow Analyzer doesn't accept the absolute path '%s'. Use a path relative to your workspace.`,

    SymlinkRejected:
        `Flow Analyzer doesn't accept '%s' because it's a symbolic link. Use the path of the file it points to.`,

    DuplicatePathRejected:
        `Flow Analyzer doesn't accept '%s' because it duplicates another path. Paths that differ only by letter case count as duplicates, so include each path only once.`,

    ExcessiveFileCount:
        `This workspace contains %d Flow files, which exceeds the limit of %d. Analyze fewer Flow files, or increase engines.flow-analyzer.max_file_count, and run the command again.`,

    SizeLimitExceeded:
        `File '%s' is %d bytes, which exceeds the limit of %d bytes. Reduce the file size, or increase engines.flow-analyzer.max_file_bytes, and run the command again.`,

    HttpError:
        `Flow Analyzer couldn't complete the request to '%s'. The server returned HTTP %d: %s`,

    RequestTimedOut:
        `Flow Analyzer couldn't finish the scan because it timed out. Increase the timeout in code-analyzer.yml, and run the command again. The default is 300000 milliseconds (5 minutes).`,

    NonJsonErrorResponse:
        `The server returned an HTML page instead of a JSON error. The page title is '%s'. The request might have failed at a gateway before it reached the Salesforce API.`
};

export function getMessage(msgId: string, ...args: (string | number)[]): string {
    return getMessageFromCatalog(MESSAGE_CATALOG, msgId, ...args);
}
