export type UserRole = 'parent' | 'child';

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  family_id: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface Family {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

export interface InviteCode {
  code: string;
  family_id: string;
  expires_at: unknown;
  revoked_at?: unknown;
}
export interface FamilyMember {
  id: string;
  family_id: string;
  user_id: string;
  role: UserRole;
  created_at: string;
}

export interface Rule {
  id: string;
  child_id: string;
  family_id: string;
  daily_limit_minutes: number;
  bedtime_start: string;
  bedtime_end: string;
  blocked_apps: string[];
  is_paused: boolean;
  updated_at: string;
}

export interface AppUsage {
  package_name: string;
  app_name: string;
  minutes: number;
}

export interface UsageDay {
  id: string;
  child_id: string;
  family_id: string;
  date: string;
  total_minutes: number;
  by_package: AppUsage[];
  source: 'android' | 'manual';
  updated_at: string;
}

export interface ExtensionRequest {
  id: string;
  child_id: string;
  family_id: string;
  requested_minutes: number;
  reason: string;
  status: 'pending' | 'approved' | 'denied';
  responded_by: string | null;
  responded_at: string | null;
  created_at: string;
}

export interface ChildWithProfile extends FamilyMember {
  profiles: Profile;
  rules: Rule | null;
}
