import {
    ConfigDescription,
    ConfigObject,
    ConfigValueExtractor,
    Engine,
    EnginePluginV1
} from '@salesforce/code-analyzer-engine-api';
import { ConfigAggregator } from '@salesforce/core';
import { FlowAnalyzerEngine } from './engine';
import { ENGINE_NAME } from './constants';
import {
    FLOW_ANALYZER_ENGINE_CONFIG_DESCRIPTION,
    FlowAnalyzerEngineConfig,
    validateAndNormalizeConfig
} from './config';

export class FlowAnalyzerEnginePlugin extends EnginePluginV1 {
    getAvailableEngineNames(): string[] {
        return [ENGINE_NAME];
    }

    describeEngineConfig(engineName: string): ConfigDescription {
        validateEngineName(engineName);
        return FLOW_ANALYZER_ENGINE_CONFIG_DESCRIPTION;
    }

    async createEngineConfig(engineName: string, configValueExtractor: ConfigValueExtractor): Promise<ConfigObject> {
        validateEngineName(engineName);
        const config = await validateAndNormalizeConfig(configValueExtractor);
        if (!config.target_org) {
            config.target_org = this.getDefaultTargetOrg();
        }
        return config as ConfigObject;
    }

    async createEngine(engineName: string, engineConfig: ConfigObject): Promise<Engine> {
        validateEngineName(engineName);
        return new FlowAnalyzerEngine(engineConfig as FlowAnalyzerEngineConfig);
    }

    private getDefaultTargetOrg(): string | undefined {
        try {
            const value = ConfigAggregator.getValue('target-org').value;
            return typeof value === 'string' ? value.trim() || undefined : undefined;
        } catch {
            // Org configuration is optional for other engines in the same scan.
            return undefined;
        }
    }
}

function validateEngineName(engineName: string): void {
    if (engineName !== ENGINE_NAME) {
        throw new Error(`Expected engine '${ENGINE_NAME}' but received '${engineName}'.`);
    }
}
