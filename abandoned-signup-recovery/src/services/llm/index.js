// LLM service factory. Selects the provider implementation from config and
// exposes a single shared instance. Swapping providers is a one-line change
// here; no business-logic file imports a concrete provider directly.

import { config } from '../../config/index.js';
import { AnthropicLLMService } from './AnthropicLLMService.js';

/** @returns {import('./LLMService.js').LLMService} */
function createLLMService() {
  switch (config.llm.provider) {
    case 'anthropic':
      return new AnthropicLLMService({
        apiKey: config.llm.apiKey,
        model: config.llm.model,
        programContext: config.program,
      });
    default:
      throw new Error(`Unsupported LLM provider: ${config.llm.provider}`);
  }
}

export const llmService = createLLMService();
export default llmService;
