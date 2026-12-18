import {
  type VercelIncomingRequest,
  createVercelEndpointHandler,
} from '@meterline/api/serverless';
import type { ServerResponse } from 'node:http';

const handler = createVercelEndpointHandler('intake');

export default async function intakeHandler(
  req: VercelIncomingRequest,
  res: ServerResponse,
): Promise<void> {
  await handler(req, res);
}
