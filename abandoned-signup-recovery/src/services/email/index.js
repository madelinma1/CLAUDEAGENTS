// Email service factory. Chooses the provider from config and exposes a single
// shared instance. Substitute a provider by implementing EmailService and
// registering it here.

import { config } from '../../config/index.js';
import { ResendEmailService } from './ResendEmailService.js';

/** @returns {import('./EmailService.js').EmailService} */
function createEmailService() {
  switch (config.email.provider) {
    case 'resend':
      return new ResendEmailService({
        apiKey: config.email.resendApiKey,
        from: config.email.from,
        replyTo: config.email.replyTo,
      });
    default:
      throw new Error(`Unsupported email provider: ${config.email.provider}`);
  }
}

export const emailService = createEmailService();
export default emailService;
