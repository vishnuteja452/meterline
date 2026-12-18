import {
  type VercelIncomingRequest,
  createVercelEndpointHandler,
} from '@meterline/api/serverless';
import type { ServerResponse } from 'node:http';

const handler = createVercelEndpointHandler('health');

export default async function healthHandler(
  req: VercelIncomingRequest,
  res: ServerResponse,
): Promise<void> {
  await handler(req, res);
}
