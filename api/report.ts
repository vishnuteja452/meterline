import {
  type VercelIncomingRequest,
  createVercelEndpointHandler,
} from '@meterline/api/serverless';
import type { ServerResponse } from 'node:http';

const handler = createVercelEndpointHandler('report');

export default async function reportHandler(
  req: VercelIncomingRequest,
  res: ServerResponse,
): Promise<void> {
  await handler(req, res);
}
