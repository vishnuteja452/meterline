import {
  type VercelIncomingRequest,
  createVercelEndpointHandler,
} from '@meterline/api/serverless';
import type { ServerResponse } from 'node:http';

const handler = createVercelEndpointHandler('calculate');

export default async function calculateHandler(
  req: VercelIncomingRequest,
  res: ServerResponse,
): Promise<void> {
  await handler(req, res);
}
