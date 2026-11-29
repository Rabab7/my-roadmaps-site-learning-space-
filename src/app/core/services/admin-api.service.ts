import { inject, Injectable } from '@angular/core';
import type {
  AdminAuditLogsResponse,
  AdminCurriculumDifficultyFilter,
  AdminCurriculumPreviewFilter,
  AdminCurriculumResponse,
  AdminOverviewStats,
  AdminSettingsResponse,
  AdminStudentDetail,
  AdminStudentsListResponse,
  AdminStudentSummary,
  PlatformSettingKey,
} from '../models/curriculum.models';
import { SupabaseService } from './supabase.service';

export interface AdminCurriculumImpactResult {
  ok: boolean;
  entityType: 'track' | 'level' | 'lesson';
  targetId: string;
  affectedLessonsCount: number;
  studentsWithProgressCount: number;
  customResourcesCount: number;
}

export interface AdminCurriculumMutationResult {
  ok: boolean;
  id?: string;
  version?: number;
  etag?: string;
  publishedAt?: string;
  isArchived?: boolean;
  deleted?: boolean;
  orderedIds?: string[];
  seededTracks?: number;
  seededLevels?: number;
  seededLessons?: number;
  seededMilestones?: number;
  updatedLessons?: number;
  insertedMissingLessons?: number;
  auditLogged?: boolean;
}

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly validationErrors?: string[],
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly supabase = inject(SupabaseService);

  private async authorizedFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await this.supabase.getAccessToken();
    if (!token) {
      throw new Error('Authentication session expired. Please sign in again.');
    }

    const res = await fetch(url, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    });

    const data = (await res.json().catch(() => null)) as
      | (T & { error?: string; code?: string; validationErrors?: string[] })
      | null;
    if (!res.ok) {
      throw new AdminApiError(
        data?.error || `Request failed (HTTP ${res.status}).`,
        res.status,
        data?.code,
        Array.isArray(data?.validationErrors) ? data.validationErrors : undefined,
      );
    }
    if (!data) {
      throw new Error('Empty response returned by server.');
    }
    return data;
  }

  fetchOverview(): Promise<AdminOverviewStats> {
    return this.authorizedFetch<AdminOverviewStats>('/api/admin/overview');
  }

  fetchCurriculum(options: {
    search?: string;
    track?: string;
    difficulty?: AdminCurriculumDifficultyFilter;
    preview?: AdminCurriculumPreviewFilter;
    mode?: 'published' | 'draft';
  } = {}): Promise<AdminCurriculumResponse> {
    const params = new URLSearchParams();
    if (options.search?.trim()) params.set('search', options.search.trim());
    if (options.track && options.track !== 'all') params.set('track', options.track);
    if (options.difficulty && options.difficulty !== 'all') {
      params.set('difficulty', options.difficulty);
    }
    if (options.preview && options.preview !== 'all') params.set('preview', options.preview);
    if (options.mode === 'draft') params.set('mode', 'draft');
    const qs = params.toString();
    return this.authorizedFetch<AdminCurriculumResponse>(
      qs ? `/api/admin/curriculum?${qs}` : '/api/admin/curriculum',
    );
  }

  mutateCurriculum<T = AdminCurriculumMutationResult>(
    action: string,
    payload: Record<string, unknown> = {},
    method: 'POST' | 'PATCH' = 'POST',
  ): Promise<T> {
    return this.authorizedFetch<T>('/api/admin/curriculum', {
      method,
      body: JSON.stringify({ action, ...payload }),
    });
  }

  checkCurriculumImpact(
    entityType: 'track' | 'level' | 'lesson',
    targetId: string,
  ): Promise<AdminCurriculumImpactResult> {
    return this.mutateCurriculum<AdminCurriculumImpactResult>('checkImpact', {
      entityType,
      targetId,
    });
  }

  fetchStudentsPage(options: {
    search?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  } = {}): Promise<AdminStudentsListResponse> {
    const params = new URLSearchParams();
    if (options.search?.trim()) params.set('search', options.search.trim());
    if (options.status && options.status !== 'all') params.set('status', options.status);
    params.set('page', String(options.page || 1));
    params.set('pageSize', String(options.pageSize || 12));
    return this.authorizedFetch<AdminStudentsListResponse>(
      `/api/admin/students?${params.toString()}`,
    );
  }

  async fetchStudents(search = '', status = 'all'): Promise<AdminStudentSummary[]> {
    const res = await this.fetchStudentsPage({ search, status, page: 1, pageSize: 50 });
    return res.students || [];
  }

  fetchStudentDetail(userId: string): Promise<AdminStudentDetail> {
    const params = new URLSearchParams({ userId });
    return this.authorizedFetch<AdminStudentDetail>(`/api/admin/students?${params.toString()}`);
  }

  updateStudentAccount(
    userId: string,
    action: 'suspend' | 'activate' | 'updateProfile',
    fullName?: string,
  ): Promise<{ ok: boolean; suspended?: boolean; fullName?: string; auditLogged?: boolean }> {
    return this.authorizedFetch('/api/admin/students', {
      method: 'PATCH',
      body: JSON.stringify({ userId, action, fullName }),
    });
  }

  fetchSecuritySettings(): Promise<AdminSettingsResponse> {
    return this.authorizedFetch<AdminSettingsResponse>('/api/admin/settings');
  }

  updatePlatformSetting(
    key: PlatformSettingKey,
    value: unknown,
  ): Promise<{ ok: boolean; auditLogged?: boolean }> {
    return this.authorizedFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ key, value }),
    });
  }

  fetchAuditLogs(options: {
    page?: number;
    pageSize?: number;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<AdminAuditLogsResponse> {
    const params = new URLSearchParams();
    params.set('page', String(options.page || 1));
    params.set('pageSize', String(options.pageSize || 15));
    if (options.action?.trim()) params.set('action', options.action.trim());
    if (options.dateFrom?.trim()) params.set('dateFrom', options.dateFrom.trim());
    if (options.dateTo?.trim()) params.set('dateTo', options.dateTo.trim());
    return this.authorizedFetch<AdminAuditLogsResponse>(
      `/api/admin/audit-logs?${params.toString()}`,
    );
  }
}
