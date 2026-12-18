// Formato das respostas da API (backend/app/api).

export type Role = 'employee' | 'manager' | 'admin';
export type CategoryKey = 'tecnicos' | 'ingles' | 'negocio' | 'eventos';
export type TrainingStatus = 'pending' | 'approved' | 'rejected';
export type TrainingSource = 'employee' | 'hr' | 'import';

export interface Me {
  id: number;
  name: string;
  email: string;
  team: string | null;
  role: Role;
  must_change: boolean;
  my_pending: number;
  approvals: number;
}

export interface Category {
  id: number;
  key: CategoryKey;
  name: string;
  short: string;
  min_hours: number | null;
  max_hours: number | null;
}

export interface Settings {
  annual_goal: number;
  max_managers: number;
}

export interface CategoryProgress extends Category {
  approved: number;
  pending: number;
  counted: number;
  excess: number;
  missing: number;
  status: 'none' | 'below' | 'ok' | 'max';
}

export interface Totals {
  approved: number;
  counted: number;
  pending: number;
  goal: number;
  goal_pct: number;
  missing_to_goal: number;
  mins_missing: string[];
  met_goal: boolean;
}

export interface PersonSummary {
  id: number;
  name: string;
  email: string;
  team: string | null;
}

export interface Progress {
  user: PersonSummary & {
    job_title: string | null;
    manager: string | null;
    role: Role;
    active: boolean;
    deactivated_at: string | null;
  };
  year: number;
  years: number[];
  categories: CategoryProgress[];
  totals: Totals;
}

export type EmployeeProgress = PersonSummary & Pick<Progress, 'categories' | 'totals'>;

export interface Overview {
  year: number;
  years: number[];
  goal: number;
  monthly: number[];
  pending_count: number;
  categories: Category[];
  employees: EmployeeProgress[];
}

export interface Training {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  user_active: boolean;
  category_id: number;
  category_key: CategoryKey;
  category_name: string;
  name: string;
  institution: string | null;
  description: string | null;
  hours: number;
  completion_date: string | null;
  /** Data que define o ano em que as horas contam. */
  cycle_date: string;
  status: TrainingStatus;
  rejection_reason: string | null;
  source: TrainingSource;
  has_cert: boolean;
  cert_name: string | null;
  created_at: string;
  /** Os nomes de quem lançou, analisou e editou só vêm para a gestão. */
  creator_name: string | null;
  reviewed_at: string | null;
  reviewer_name: string | null;
}

/** Uma página da lista. total e hours são de tudo o que os filtros encontram. */
export interface TrainingPage {
  items: Training[];
  page: number;
  pages: number;
  page_size: number;
  total: number;
  all_pending: boolean;
  /** Horas aprovadas ou, se todos estão em análise, as horas em análise. */
  hours: number;
}

export interface TrainingChange {
  id: number;
  changed_at: string;
  author_name: string | null;
  fields: {
    field: 'category_id' | 'name' | 'institution' | 'description' | 'hours' | 'completion_date';
    from: string | number | null;
    to: string | number | null;
  }[];
}

export interface User extends PersonSummary {
  job_title: string | null;
  manager: string | null;
  role: Role;
  active: boolean;
  deactivated_at: string | null;
  must_change: boolean;
  /** Por que quem está logado não pode gerar senha para esta pessoa (null = pode). */
  reset_password_problem: string | null;
}

export interface ProvisionalPassword {
  name: string;
  email: string;
  password: string;
}

export interface TrainingImportRow {
  line: number;
  status: 'ok' | 'adjusted' | 'duplicate' | 'error';
  message: string;
  user_name: string | null;
  category_key: CategoryKey | null;
  category_name: string | null;
  course: string;
  institution: string | null;
  hours: number | null;
  date: string | null;
}

export interface TrainingImportResult {
  created: number;
  rows: TrainingImportRow[];
}

export interface PersonImportRow {
  line?: number;
  name: string;
  email: string;
  job_title?: string | null;
  manager?: string | null;
  team?: string | null;
  role?: Role;
  status: 'new' | 'updated' | 'reactivated' | 'unchanged' | 'error' | 'deactivate';
  message?: string;
  changes: { field: string; label: string; from: string | null; to: string | null }[];
}

export interface PeopleImportResult {
  rows: PersonImportRow[];
  deactivate: (Omit<PersonImportRow, 'status' | 'changes'> & { id: number })[];
  self_missing: boolean;
  passwords?: ProvisionalPassword[];
}
