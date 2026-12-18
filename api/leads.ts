import {
  type VercelIncomingRequest,
  createVercelEndpointHandler,
} from '@meterline/api/serverless';
import type { ServerResponse } from 'node:http';

const handler = createVercelEndpointHandler('leads');

export default async function leadsHandler(
  req: VercelIncomingRequest,
  res: ServerResponse,
): Promise<void> {
  await handler(req, res);
}
