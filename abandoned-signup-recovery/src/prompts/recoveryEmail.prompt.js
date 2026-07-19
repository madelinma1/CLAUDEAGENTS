// Prompt templates for recovery emails.
//
// These functions are pure text builders: given a user, a stage, and program
// context, they return the system + user prompt strings. They contain NO
// business logic — deciding which stage to run, or whether to run at all, is
// the responsibility of the recovery service. Keeping prompts free of control
// flow makes them easy to iterate on and to A/B test.

import { RecoveryStage } from '../utils/constants.js';

const BASE_SYSTEM = `You are an expert lifecycle-marketing copywriter for an online education program.
You write warm, human, high-converting recovery emails to people who started signing up but have not yet completed payment.

Rules:
- Write to one person, by first name. Never sound like a mass email.
- Be genuinely helpful and low-pressure. Respect the reader's intelligence.
- Never invent facts, discounts, testimonials, or guarantees that were not provided in the context.
- Keep the HTML simple and email-client-safe: inline-friendly tags only (p, a, strong, em, ul, li, br). No <style> blocks, no external CSS, no images.
- The call-to-action must link to the provided checkout URL.
- The plain-text version must convey the same message as the HTML without markup.
- Return only the requested structured fields.`;

/**
 * @param {object} params
 * @param {import('../services/llm/LLMService.js').RecoveryEmailUser} params.user
 * @param {number} params.stage
 * @param {object} params.context  Program context (from config.program).
 * @returns {{ system: string, user: string }}
 */
export function buildRecoveryEmailPrompt({ user, stage, context }) {
  const firstName = (user.name || '').trim().split(/\s+/)[0] || 'there';
  const comments = user.commentsField?.trim();

  const contextLines = [
    `Program name: ${context.name}`,
    `Checkout URL (use as the CTA link): ${context.checkoutUrl}`,
    `Support email: ${context.supportEmail}`,
    context.cohortStartDate ? `Cohort start date: ${context.cohortStartDate}` : null,
    context.registrationDeadline ? `Registration deadline: ${context.registrationDeadline}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const commentsBlock = comments
    ? `The person left this note at signup (use it to infer and address their specific hesitations or questions):\n"""\n${comments}\n"""`
    : 'The person did not leave a note at signup. Address common, general hesitations (time commitment, value, whether it is right for them).';

  const stageBrief =
    stage === RecoveryStage.DAY_3
      ? `This is the DAY 3 email — the first, supportive follow-up. Goals:
- Acknowledge that hesitation is normal.
- Answer the questions inferred from their note.
- Reinforce the concrete value of the program.
- Reduce friction (make completing feel easy).
- Encourage completion warmly, WITHOUT pressure or urgency tactics.`
      : `This is the DAY 5 email — the final, concise, persuasive follow-up. Goals:
- Be shorter and more direct than a first email.
- Create legitimate urgency using the registration deadline / cohort start when available.
- Use scarcity only if it is truthful given the context; do not fabricate it.
- End with one clear, single call-to-action.`;

  const userPrompt = `Program context:
${contextLines}

Recipient:
- First name: ${firstName}

${commentsBlock}

${stageBrief}

Write the recovery email now.`;

  return { system: BASE_SYSTEM, user: userPrompt };
}

export default buildRecoveryEmailPrompt;
