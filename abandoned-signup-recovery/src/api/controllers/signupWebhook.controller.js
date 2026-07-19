// Signup webhook controller. Thin: validates input, delegates to the service,
// returns a response. No business logic here.

import { parseSignupEvent } from '../validators/signup.validator.js';
import { signupService } from '../../services/signup.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const handleSignupWebhook = asyncHandler(async (req, res) => {
  const event = parseSignupEvent(req.body);
  const signup = await signupService.handleSignup(event);

  // 202 Accepted: the signup is stored and the funnel scheduled; email work
  // happens asynchronously via the queue.
  res.status(202).json({
    status: 'accepted',
    signup: { id: signup.id, funnelStage: signup.funnelStage, isPaid: signup.isPaid },
  });
});

export default handleSignupWebhook;
