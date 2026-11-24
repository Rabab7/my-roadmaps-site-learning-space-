import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  isMissingRelationOrColumnError,
  sendJson,
  verifySuperAdmin,
} from '../../server-lib/admin-auth.js';

function parseIsoDateBoundary(raw: string, endOfDay: boolean): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T${endOfDay ? '23:59:59.999Z' : '00:00:00.000Z'}`;
  }
  const ts = Date.parse(trimmed);
  if (Number.isNaN(ts)) return null;
  return new Date(ts).toISOString();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const ctx = await verifySuperAdmin(req, res);
  if (!ctx) return;

  const { supabaseAdmin } = ctx;
  const parsedUrl = new URL(req.url || '/', 'http://localhost');

  const rawPage = Number(parsedUrl.searchParams.get('page') || '1');
  const rawPageSize = Number(parsedUrl.searchParams.get('pageSize') || '20');
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? Math.min(rawPage, 500) : 1;
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize >= 1 ? Math.min(rawPageSize, 50) : 20;

  const actionFilter = (parsedUrl.searchParams.get('action') || '').trim().slice(0, 100);
  const dateFrom = parseIsoDateBoundary(parsedUrl.searchParams.get('dateFrom') || '', false);
  const dateTo = parseIsoDateBoundary(parsedUrl.searchParams.get('dateTo') || '', true);

  const offset = (page - 1) * pageSize;

  try {
    let query = supabaseAdmin
      .from('admin_audit_logs')
      .select('id, admin_user_id, action, target_type, target_id, metadata, created_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (actionFilter) {
      query = query.eq('action', actionFilter);
    }
    if (dateFrom) {
      query = query.gte('created_at', dateFrom);
    }
    if (dateTo) {
      query = query.lte('created_at', dateTo);
    }

    const { data, count, error } = await query;

    if (error) {
      if (isMissingRelationOrColumnError(error)) {
        sendJson(res, 200, {
          tableReady: false,
          logs: [],
          page,
          pageSize,
          totalCount: 0,
          availableActions: [],
        });
        return;
      }
      sendJson(res, 500, { error: 'Failed to retrieve admin audit logs.' });
      return;
    }

    const { data: actionRows } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('action')
      .order('created_at', { ascending: false })
      .limit(100);

    const availableActions = Array.from(
      new Set((actionRows || []).map((r) => String(r.action || '')).filter(Boolean)),
    ).sort();

    sendJson(res, 200, {
      tableReady: true,
      logs: (data || []).map((row) => ({
        id: String(row.id),
        adminUserId: String(row.admin_user_id),
        action: String(row.action),
        targetType: String(row.target_type),
        targetId: String(row.target_id || ''),
        metadata:
          row.metadata && typeof row.metadata === 'object'
            ? (row.metadata as Record<string, unknown>)
            : {},
        createdAt: String(row.created_at || ''),
      })),
      page,
      pageSize,
      totalCount: count ?? 0,
      availableActions,
    });
  } catch {
    sendJson(res, 500, { error: 'Unable to load admin audit logs.' });
  }
}
