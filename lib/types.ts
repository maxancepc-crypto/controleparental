export type UserRole = 'parent' | 'child';

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
}

export interface Family {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  created_at: string;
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

export interface UsageSession {
  id: string;
  child_id: string;
  family_id: string;
  app_name: string;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  created_at: string;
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
