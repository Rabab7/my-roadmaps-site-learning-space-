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

export type SubjectId = 'js' | 'ts' | 'ds' | 'alg' | 'ps';

export type LessonDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type LessonStatus = 'not-started' | 'in-progress' | 'completed';

export type ThemeMode = 'light' | 'dark';

export interface ResourceItem {
  id: string;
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

export interface ExerciseItem {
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
  completionChecklist: string[];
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

export interface LearningTrackerState {
  lessons: Record<string, boolean>;
  resources: Record<string, boolean>;
  exercises: Record<string, boolean>;
  checklists: Record<string, boolean>;
  customResources: Record<string, CustomResource[]>;
  customRoadmaps: Partial<Record<SubjectId, CustomTrackRoadmap>>;
  customTracks: DashboardCustomTrack[];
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
