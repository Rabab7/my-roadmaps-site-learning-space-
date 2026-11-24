import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createServiceRoleClient,
  extractBearerToken,
  sendJson,
} from '../../server-lib/admin-auth.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  if (req.method === 'HEAD') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end();
    return;
  }

  const supabaseAdmin = createServiceRoleClient();
  if (!supabaseAdmin) {
    sendJson(res, 503, {
      authenticated: false,
      isAdmin: false,
      error: 'Server admin configuration is missing.',
    });
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    sendJson(res, 401, {
      authenticated: false,
      isAdmin: false,
      error: 'Authentication required.',
    });
    return;
  }

  try {
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
    if (userError || !userData?.user) {
      sendJson(res, 401, {
        authenticated: false,
        isAdmin: false,
        error: 'Invalid or expired session.',
      });
      return;
    }

    const { data: adminRow, error: adminError } = await supabaseAdmin
      .from('platform_admins')
      .select('singleton, user_id')
      .eq('user_id', userData.user.id)
      .maybeSingle();

    if (adminError) {
      sendJson(res, 500, {
        authenticated: true,
        isAdmin: false,
        error: 'Failed to check administrator authorization.',
      });
      return;
    }

    if (!adminRow) {
      sendJson(res, 403, {
        authenticated: true,
        isAdmin: false,
        error: 'Access denied. Super Admin authorization required.',
      });
      return;
    }

    sendJson(res, 200, {
      authenticated: true,
      isAdmin: true,
      user: {
        id: userData.user.id,
        email: userData.user.email || '',
      },
    });
  } catch {
    sendJson(res, 500, {
      authenticated: false,
      isAdmin: false,
      error: 'Unable to validate administrator session.',
    });
  }
}
