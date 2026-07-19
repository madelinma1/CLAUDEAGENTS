// Abstract LLM interface. Business logic depends only on this contract, never
// on a concrete provider SDK, so the underlying model can be swapped by adding
// a new implementation and updating the factory (see ./index.js).

/**
 * @typedef {object} RecoveryEmailContent
 * @property {string} subject      Email subject line.
 * @property {string} previewText  Inbox preview / preheader text.
 * @property {string} html         Full HTML body.
 * @property {string} text         Plain-text fallback body.
 */

/**
 * @typedef {object} RecoveryEmailUser
 * @property {string} name
 * @property {string} email
 * @property {string|null} commentsField
 */

export class LLMService {
  /**
   * Generate a recovery email for a user at a given funnel stage.
   *
   * Implementations must NOT contain business logic (which stage to send, when
   * to send, whether the user has paid). They receive the stage as input and
   * return structured content only.
   *
   * @param {RecoveryEmailUser} _user
   * @param {number} _stage  RecoveryStage.DAY_3 (1) or RecoveryStage.DAY_5 (2).
   * @returns {Promise<RecoveryEmailContent>}
   */
  // eslint-disable-next-line class-methods-use-this, no-unused-vars
  async generateRecoveryEmail(_user, _stage) {
    throw new Error('LLMService.generateRecoveryEmail() must be implemented by a subclass');
  }
}

export default LLMService;
