/** An expected engine error whose message is sufficient for the scan report. */
export class FlowAnalyzerError extends Error {
    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
        this.stack = undefined;
    }
}

/** A non-success response from a Flow Analyzer HTTP request. */
export class FlowAnalyzerHttpError extends FlowAnalyzerError {
    constructor(public readonly status: number, message: string) {
        super(message);
    }
}

export class FlowAnalyzerTimeoutError extends FlowAnalyzerError {}
