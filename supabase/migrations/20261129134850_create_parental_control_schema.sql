/*
# Parental Control App — Database Schema

Creates the full data model for a parental control application with:
- User profiles with roles (parent / child)
- Family groups linking parents and children
- Screen-time rules (daily time limit, bedtime, blocked apps, pause)
- Usage sessions tracking actual screen time per day
- Extension requests from children to parents

## Tables
1. profiles — role + display name per auth user
2. families — family group with invite code
3. family_members — links users to families with role
4. rules — per-child screen-time rules
5. usage_sessions — usage records per child
6. extension_requests — child asks parent for extra time

## Security
- RLS on all tables, scoped to authenticated users.
- Ownership and family-membership checks on every policy.
- Parents manage children in their family; children see their own data.
- SECURITY DEFINER function to look up a family by invite code.
*/

-- ============ TABLES (created first, policies after) ============

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'parent' CHECK (role IN ('parent', 'child')),
  avatar_url text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Ma Famille',
  invite_code text NOT NULL UNIQUE DEFAULT upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6)),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('parent', 'child')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (family_id, user_id)
);

CREATE TABLE IF NOT EXISTS rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  daily_limit_minutes int NOT NULL DEFAULT 120 CHECK (daily_limit_minutes >= 0),
  bedtime_start text DEFAULT '21:00',
  bedtime_end text DEFAULT '07:00',
  blocked_apps text[] DEFAULT '{}',
  is_paused boolean NOT NULL DEFAULT false,
  updated_at timestamptz DEFAULT now(),
  UNIQUE (child_id)
);

CREATE TABLE IF NOT EXISTS usage_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  app_name text NOT NULL DEFAULT 'Général',
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  duration_minutes int NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_child_date ON usage_sessions (child_id, started_at);

CREATE TABLE IF NOT EXISTS extension_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  requested_minutes int NOT NULL CHECK (requested_minutes > 0),
  reason text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied')),
  responded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  responded_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ext_req_family_status ON extension_requests (family_id, status);

-- ============ RLS ENABLE ============

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_requests ENABLE ROW LEVEL SECURITY;

-- ============ GRANTS ============

GRANT SELECT, INSERT, UPDATE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON families TO authenticated;
GRANT SELECT, INSERT, DELETE ON family_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON rules TO authenticated;
GRANT SELECT, INSERT, UPDATE ON usage_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON extension_requests TO authenticated;

-- ============ POLICIES: profiles ============

DROP POLICY IF EXISTS "profiles_select_own" ON profiles;
CREATE POLICY "profiles_select_own"
ON profiles FOR SELECT TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own"
ON profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own"
ON profiles FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- ============ POLICIES: families ============

DROP POLICY IF EXISTS "families_select_member" ON families;
CREATE POLICY "families_select_member"
ON families FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = families.id AND fm.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "families_insert_creator" ON families;
CREATE POLICY "families_insert_creator"
ON families FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "families_update_creator" ON families;
CREATE POLICY "families_update_creator"
ON families FOR UPDATE TO authenticated
USING (created_by = auth.uid())
WITH CHECK (created_by = auth.uid());

-- ============ POLICIES: family_members ============

DROP POLICY IF EXISTS "fm_select_member" ON family_members;
CREATE POLICY "fm_select_member"
ON family_members FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM family_members fm2
    WHERE fm2.family_id = family_members.family_id AND fm2.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "fm_insert_self" ON family_members;
CREATE POLICY "fm_insert_self"
ON family_members FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "fm_delete_parent" ON family_members;
CREATE POLICY "fm_delete_parent"
ON family_members FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM family_members fm2
    WHERE fm2.family_id = family_members.family_id
      AND fm2.user_id = auth.uid()
      AND fm2.role = 'parent'
  )
);

-- ============ POLICIES: rules ============

DROP POLICY IF EXISTS "rules_select" ON rules;
CREATE POLICY "rules_select"
ON rules FOR SELECT TO authenticated
USING (
  child_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = rules.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
);

DROP POLICY IF EXISTS "rules_insert_parent" ON rules;
CREATE POLICY "rules_insert_parent"
ON rules FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = rules.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
);

DROP POLICY IF EXISTS "rules_update_parent" ON rules;
CREATE POLICY "rules_update_parent"
ON rules FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = rules.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = rules.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
);

-- ============ POLICIES: usage_sessions ============

DROP POLICY IF EXISTS "usage_select" ON usage_sessions;
CREATE POLICY "usage_select"
ON usage_sessions FOR SELECT TO authenticated
USING (
  child_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = usage_sessions.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
);

DROP POLICY IF EXISTS "usage_insert_self" ON usage_sessions;
CREATE POLICY "usage_insert_self"
ON usage_sessions FOR INSERT TO authenticated
WITH CHECK (child_id = auth.uid());

DROP POLICY IF EXISTS "usage_update_self" ON usage_sessions;
CREATE POLICY "usage_update_self"
ON usage_sessions FOR UPDATE TO authenticated
USING (child_id = auth.uid())
WITH CHECK (child_id = auth.uid());

-- ============ POLICIES: extension_requests ============

DROP POLICY IF EXISTS "extreq_select" ON extension_requests;
CREATE POLICY "extreq_select"
ON extension_requests FOR SELECT TO authenticated
USING (
  child_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = extension_requests.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
);

DROP POLICY IF EXISTS "extreq_insert_child" ON extension_requests;
CREATE POLICY "extreq_insert_child"
ON extension_requests FOR INSERT TO authenticated
WITH CHECK (child_id = auth.uid());

DROP POLICY IF EXISTS "extreq_update_parent" ON extension_requests;
CREATE POLICY "extreq_update_parent"
ON extension_requests FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = extension_requests.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM family_members fm
    WHERE fm.family_id = extension_requests.family_id
      AND fm.user_id = auth.uid()
      AND fm.role = 'parent'
  )
);

-- ============ FUNCTION: get_family_by_invite_code ============

CREATE OR REPLACE FUNCTION get_family_by_invite_code(p_code text)
RETURNS TABLE (id uuid, name text, invite_code text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.id, f.name, f.invite_code
  FROM families f
  WHERE f.invite_code = upper(p_code)
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION get_family_by_invite_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_family_by_invite_code(text) TO authenticated;
