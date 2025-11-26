import type { VercelRequest, VercelResponse } from '@vercel/node';

const DEFAULT_RELAYER_URL = 'https://relayer.testnet.zama.org/v1/public-decrypt';
const RELAYER_URL = process.env.RELAYER_URL ?? DEFAULT_RELAYER_URL;
const RELAYER_API_KEY_HEADER = process.env.RELAYER_API_KEY_HEADER ?? 'x-api-key';

async function parseJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body);
    }
    return req.body as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf-8'));
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const body = await parseJsonBody(req);

    if (!body || typeof body !== 'object' || !('handles' in body)) {
      return res.status(400).json({ error: 'Missing required "handles" field in body' });
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json'
    };

    if (process.env.RELAYER_API_KEY) {
      headers[RELAYER_API_KEY_HEADER] = process.env.RELAYER_API_KEY;
    }

    const relayerResponse = await fetch(RELAYER_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });

    const responseBuffer = Buffer.from(await relayerResponse.arrayBuffer());

    res.status(relayerResponse.status);
    relayerResponse.headers.forEach((value, key) => {
      // Skip hop-by-hop headers and content-length (recalculated by Vercel)
      if (['transfer-encoding', 'content-length', 'connection'].includes(key.toLowerCase())) {
        return;
      }
      res.setHeader(key, value);
    });

    return res.send(responseBuffer);
  } catch (error) {
    console.error('Relayer proxy error:', error);
    return res.status(500).json({
      error: 'Relayer proxy failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}

