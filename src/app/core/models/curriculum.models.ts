export type ResourceLanguage = 'Arabic' | 'English';

export type ResourceCategory =
  | 'Videos & Courses'
  | 'Articles & Tutorials'
  | 'Official Documentation'
  | 'Books & Learning Guides'
  | 'Interactive Learning'
  | 'Visual Explanations & Simulations'
  | 'Practice & Coding Challenges'
  | 'GitHub Repositories & Examples';

export const RESOURCE_CATEGORY_ORDER: readonly ResourceCategory[] = [
  'Videos & Courses',
  'Articles & Tutorials',
  'Official Documentation',
  'Books & Learning Guides',
  'Interactive Learning',
  'Visual Explanations & Simulations',
  'Practice & Coding Challenges',
  'GitHub Repositories & Examples',
];

export type SubjectId = string;

export type LessonDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type LessonStatus = 'not-started' | 'in-progress' | 'completed';

export type ThemeMode = 'light' | 'dark';

export interface ResourceItem {
  id: string;
  legacyIds?: string[];
  title: string;
  author: string;
  language: ResourceLanguage;
  type: ResourceCategory;
  format: string;
  duration?: string;
  url: string;
  why: string;
  cta: string;
}

export interface TrackedResourceItem extends ResourceItem {
  trackId: string;
  legacyIds: string[];
  isCustom?: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  legacyKey?: string;
}

export type ChecklistEntry = ChecklistItem | string;

export interface ExerciseItem {
  id?: string;
  legacyKey?: string;
  title: string;
  description: string;
  level: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  url: string;
}

export interface LessonItem {
  id: string;
  title: string;
  description: string;
  difficulty: LessonDifficulty;
  studyTime: string;
  keywords: string[];
  learningOutcomes: string[];
  completionChecklist: ChecklistEntry[];
  mainResources: {
    ar: ResourceItem[];
    en: ResourceItem[];
  };
  exercises: ExerciseItem[];
}

export interface RoadmapNoteLink {
  label: string;
  subjectId: SubjectId;
}

export interface RoadmapNote {
  title: string;
  required: string[];
  text: string;
  links: RoadmapNoteLink[];
}

export interface LevelItem {
  id: string;
  name: string;
  description: string;
  roadmapNote?: RoadmapNote;
  lessons: LessonItem[];
}

export interface SubjectItem {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  accentColor: string;
  description: string;
  levels: LevelItem[];
  isCustom?: boolean;
  roadmapUrl?: string;
  isArchived?: boolean;
  sortOrder?: number;
}

export interface MilestoneItem {
  id: string;
  stage: string;
  title: string;
  target: SubjectId;
  secondaryTarget?: SubjectId;
  required: string[];
  recommended: string[];
  description: string;
  prerequisites: string[];
  skills: string[];
  next: string;
  parallel: string[];
  isArchived?: boolean;
  sortOrder?: number;
}

export interface MilestoneStatusInfo {
  status: 'locked' | 'ready' | 'progress' | 'completed';
  label: string;
  progress: number;
  completed: number;
  total: number;
}

export interface CustomResource {
  id: string;
  name: string;
  url: string;
  language: ResourceLanguage;
  type: ResourceCategory;
  description: string;
}

export interface CustomRoadmapOwner {
  kind: 'customTrack' | 'trackCustom';
  ownerId: string;
  levelId: string;
}

export interface CustomTrackRoadmap {
  title: string;
  description: string;
  roadmapUrl: string;
  levels: LevelItem[];
}

export interface DashboardCustomTrack extends SubjectItem {
  roadmapUrl: string;
  isCustom: true;
}

export interface LastStudiedEntry {
  subjectId: string;
  lessonId: string;
  kind: 'official' | 'customTrack' | 'trackCustom';
  updatedAt: string;
}

export interface LearningTrackerState {
  lessons: Record<string, boolean>;
  resources: Record<string, boolean>;
  exercises: Record<string, boolean>;
  checklists: Record<string, boolean>;
  customResources: Record<string, CustomResource[]>;
  customRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>>;
  customTracks: DashboardCustomTrack[];
  lastStudied?: LastStudiedEntry | null;
  theme: ThemeMode;
}

export interface ToastMessage {
  id: number;
  text: string;
  variant: 'default' | 'success' | 'error';
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
}

export type TombstoneCategory =
  | 'lessons'
  | 'resources'
  | 'exercises'
  | 'checklists'
  | 'customResources';

export interface ProgressTombstones {
  lessons: Record<string, string>;
  resources: Record<string, string>;
  exercises: Record<string, string>;
  checklists: Record<string, string>;
  customResources: Record<string, string>;
}

export type CloudSyncStatus =
  | 'local'
  | 'loading'
  | 'syncing'
  | 'synced'
  | 'unsaved'
  | 'reconciling'
  | 'offline'
  | 'error';

export interface StudentProfile {
  id: string;
  email: string;
  fullName: string;
  avatarPath?: string | null;
  avatarUrl?: string | null;
  updatedAt: string | null;
}

export interface AuthPromptState {
  open: boolean;
  title: string;
  message: string;
  returnUrl: string;
}

export interface LegacyMigrationPromptState {
  open: boolean;
  lessonsCount: number;
  customTracksCount: number;
  customResourcesCount: number;
}

export interface AdminOverviewStats {
  totalStudents: number;
  confirmedStudents: number;
  suspendedStudents: number;
  newRegistrations7d: number;
  activeStudents7d: number;
  totalCompletedLessons: number;
  totalCompletedExercises: number;
  totalCompletedResources: number;
  totalCustomResources: number;
  totalCustomRoadmaps: number;
  customRoadmapsTableReady: boolean;
  trackEngagement: Array<{
    trackId: string;
    trackName: string;
    totalLessons: number;
    totalCompletions: number;
    averagePct: number;
  }>;
  recentRegistrations: Array<{
    id: string;
    email: string;
    fullName: string;
    createdAt: string;
    confirmed: boolean;
    suspended: boolean;
  }>;
}

export interface AdminStudentSummary {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  emailConfirmed: boolean;
  suspended: boolean;
  bannedUntil: string | null;
  completedLessonsCount: number;
  completedExercisesCount: number;
  completedResourcesCount: number;
  customResourcesCount: number;
  customRoadmapsCount: number;
  theme: ThemeMode;
}

export interface AdminStudentsListResponse {
  students: AdminStudentSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  statusCounts: {
    all: number;
    active: number;
    unconfirmed: number;
    suspended: number;
  };
}

export interface AdminStudentTrackLevelProgress {
  id: string;
  name: string;
  totalLessons: number;
  completedLessons: number;
  completionPct: number;
}

export interface AdminStudentTrackProgress {
  trackId: string;
  trackName: string;
  shortName: string;
  icon: string;
  accentColor: string;
  totalLevels: number;
  totalLessons: number;
  completedLessons: number;
  completionPct: number;
  hasCustomRoadmap: boolean;
  levels: AdminStudentTrackLevelProgress[];
}

export interface AdminStudentDetail extends AdminStudentSummary {
  completedChecklistsCount: number;
  progressUpdatedAt: string | null;
  lastStudied: LastStudiedEntry | null;
  customRoadmapsTableReady: boolean;
  lessons: Record<string, boolean>;
  trackProgress: AdminStudentTrackProgress[];
  customRoadmaps: Array<{
    id: string;
    kind: 'custom_track' | 'track_custom';
    title: string;
    subjectId: string;
    description?: string;
    roadmapUrl?: string;
    levelsCount: number;
    lessonsCount: number;
    completedLessonsCount: number;
    updatedAt: string;
  }>;
  customResources: Array<{
    id: string;
    lessonId: string;
    name: string;
    url: string;
    language: string;
    type: string;
    description?: string;
    createdAt: string;
  }>;
}

export type PlatformSettingKey =
  | 'registration_enabled'
  | 'announcement_banner'
  | 'maintenance_mode'
  | 'guest_preview_mode';

export interface AnnouncementBannerConfig {
  enabled: boolean;
  message: string;
  variant: 'info' | 'warning';
}

export interface MaintenanceModeConfig {
  enabled: boolean;
  message: string;
}

export interface GuestPreviewModeConfig {
  enabled: boolean;
  freeLessonsPerTrack: number;
}

export interface PublicPlatformSettings {
  registrationEnabled: boolean;
  announcementBanner: AnnouncementBannerConfig;
  maintenanceMode: MaintenanceModeConfig;
  guestPreviewMode: GuestPreviewModeConfig;
  source: 'database' | 'default';
}

export interface AdminPlatformSettingItem {
  key: PlatformSettingKey;
  value: unknown;
  description: string;
  isPublic: boolean;
  updatedAt: string | null;
  source: 'database' | 'default';
}

export interface AdminInfrastructureDiagnostics {
  checkedAt: string;
  environment: {
    supabaseUrlConfigured: boolean;
    supabaseAnonKeyConfigured: boolean;
    serviceRoleKeyConfigured: boolean;
  };
  database: {
    connected: boolean;
    platformAdminsCount: number | null;
    migration001Ready: boolean;
    migration002ProfilesReady: boolean;
    migration002ProgressReady: boolean;
    migration003SettingsReady: boolean;
    migration003AuditLogsReady: boolean;
    migration005ProgressCasReady?: boolean;
    migration005CustomRoadmapsTombstoneReady?: boolean;
    migration006CurriculumTablesReady?: boolean;
  };
  storage: {
    bucketCheckSucceeded: boolean;
    avatarsBucketExists: boolean;
    avatarsBucketPrivate: boolean | null;
  };
}

export interface AdminSettingsResponse {
  diagnostics: AdminInfrastructureDiagnostics;
  settingsTableReady: boolean;
  settings: AdminPlatformSettingItem[];
}

export interface AdminAuditLogItem {
  id: string;
  adminUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAuditLogsResponse {
  tableReady: boolean;
  logs: AdminAuditLogItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  availableActions: string[];
}

export type AdminCurriculumDifficultyFilter = 'all' | LessonDifficulty;
export type AdminCurriculumPreviewFilter = 'all' | 'free' | 'protected';

export interface AdminCurriculumLesson {
  id: string;
  title: string;
  description: string;
  difficulty: LessonDifficulty;
  studyTime: string;
  keywords: string[];
  learningOutcomesCount: number;
  checklistCount: number;
  arabicResourcesCount: number;
  englishResourcesCount: number;
  exercisesCount: number;
  guestPreviewEligible: boolean;
  completedStudentsCount: number;
  completionRatePct: number;
  customResourcesCount: number;
  isArchived?: boolean;
  sortOrder?: number;
  lesson: LessonItem;
}

export interface AdminCurriculumLevel {
  id: string;
  name: string;
  description: string;
  hasRoadmapNote: boolean;
  roadmapNote?: RoadmapNote;
  isArchived?: boolean;
  sortOrder?: number;
  totalLessons: number;
  freePreviewCount: number;
  totalLessonCompletions: number;
  averageCompletionPct: number;
  lessons: AdminCurriculumLesson[];
}

export interface AdminCurriculumTrack {
  trackId: string;
  trackName: string;
  shortName: string;
  icon: string;
  accentColor: string;
  description: string;
  roadmapUrl?: string;
  isArchived?: boolean;
  sortOrder?: number;
  totalLevels: number;
  totalLessons: number;
  freePreviewCount: number;
  protectedLessonsCount: number;
  totalLessonCompletions: number;
  studentsWithProgressCount: number;
  averageCompletionPct: number;
  customRoadmapsCount: number;
  customResourcesCount: number;
  levels: AdminCurriculumLevel[];
}

export interface PublicCurriculumResponse {
  version: number;
  etag: string;
  source: 'static' | 'database';
  publishedAt: string | null;
  subjects: SubjectItem[];
  milestones: MilestoneItem[];
  categoryOrder: ResourceCategory[];
}

export interface AdminCurriculumResponse {
  generatedAt: string;
  totalStudents: number;
  studentsWithProgressCount: number;
  curriculumSource?: 'static' | 'database';
  publishedVersion?: number | null;
  publishedAt?: string | null;
  draftMode?: 'published' | 'draft';
  seeded?: boolean;
  baselineReady?: boolean;
  hasUnpublishedDraftChanges?: boolean;
  migrationsReady?: {
    curriculumTablesReady: boolean;
    progressCasReady: boolean;
  };
  archivedCounts?: {
    tracks: number;
    levels: number;
    lessons: number;
    milestones: number;
  };
  milestones?: MilestoneItem[];
  totals: {
    tracksCount: number;
    levelsCount: number;
    lessonsCount: number;
    freePreviewLessonsCount: number;
    protectedLessonsCount: number;
    totalLessonCompletions: number;
  };
  filteredTotals: {
    tracksCount: number;
    levelsCount: number;
    lessonsCount: number;
    freePreviewLessonsCount: number;
    protectedLessonsCount: number;
  };
  filters: {
    search: string;
    track: string;
    difficulty: AdminCurriculumDifficultyFilter;
    preview: AdminCurriculumPreviewFilter;
  };
  guestPreviewPolicy: {
    enabled: boolean;
    freeLessonsPerTrack: number;
    source: 'database' | 'default';
    status: 'ok' | 'table_missing' | 'service_role_missing' | 'query_error';
  };
  dataStatus: {
    engagementDataReady: boolean;
    customResourcesTableReady: boolean;
    customRoadmapsTableReady: boolean;
  };
  tracks: AdminCurriculumTrack[];
}


