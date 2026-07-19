// Concrete LLM implementation backed by the Anthropic (Claude) API.
//
// It uses structured outputs so the model returns exactly the fields the email
// layer needs. To swap providers, implement LLMService with another SDK and
// register it in ./index.js — no caller changes required.

import Anthropic from '@anthropic-ai/sdk';
import { LLMService } from './LLMService.js';
import { buildRecoveryEmailPrompt } from '../../prompts/recoveryEmail.prompt.js';
import { InternalError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

// JSON schema enforced on the model's response (structured outputs).
const EMAIL_SCHEMA = {
  type: 'object',
  properties: {
    subject: { type: 'string' },
    previewText: { type: 'string' },
    html: { type: 'string' },
    text: { type: 'string' },
  },
  required: ['subject', 'previewText', 'html', 'text'],
  additionalProperties: false,
};

export class AnthropicLLMService extends LLMService {
  /**
   * @param {object} options
   * @param {string} options.apiKey
   * @param {string} options.model
   * @param {object} options.programContext  Program details for the prompt.
   */
  constructor({ apiKey, model, programContext }) {
    super();
    this.client = new Anthropic({ apiKey });
    this.model = model;
    this.programContext = programContext;
  }

  /**
   * @param {import('./LLMService.js').RecoveryEmailUser} user
   * @param {number} stage
   * @returns {Promise<import('./LLMService.js').RecoveryEmailContent>}
   */
  async generateRecoveryEmail(user, stage) {
    const { system, user: userPrompt } = buildRecoveryEmailPrompt({
      user,
      stage,
      context: this.programContext,
    });

    let response;
    try {
      response = await this.client.messages.create({
        model: this.model,
        max_tokens: 2500,
        system,
        messages: [{ role: 'user', content: userPrompt }],
        // Constrain the response to the exact structure the email layer expects.
        output_config: { format: { type: 'json_schema', schema: EMAIL_SCHEMA } },
      });
    } catch (err) {
      logger.error({ err, stage }, 'LLM request failed');
      throw new InternalError('Failed to generate recovery email', err);
    }

    if (response.stop_reason === 'refusal') {
      throw new InternalError('LLM refused to generate the recovery email');
    }

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock?.text) {
      throw new InternalError('LLM returned no content for the recovery email');
    }

    try {
      const parsed = JSON.parse(textBlock.text);
      return {
        subject: parsed.subject,
        previewText: parsed.previewText,
        html: parsed.html,
        text: parsed.text,
      };
    } catch (err) {
      logger.error({ err, raw: textBlock.text }, 'failed to parse LLM JSON output');
      throw new InternalError('LLM returned malformed structured output', err);
    }
  }
}

export default AnthropicLLMService;
