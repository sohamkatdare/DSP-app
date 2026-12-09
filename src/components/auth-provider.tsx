'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { requireSupabase, supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

type AuthState = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
};
const Context = createContext<AuthState | null>(null);
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('Auth provider missing');
  return value;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function loadProfile(current: User) {
    const db = requireSupabase();
    let result = await db
      .from('users')
      .select(
        'user_id, first_name, last_name, email, role, officer_position, approved, status, removed_from_roster_at, pledge_class, majors, minors, phone_number, uid, pronouns, expected_graduation, house_membership, gender, race, sexual_orientation, living_type',
      )
      .eq('user_id', current.id)
      .maybeSingle();
    if (!result.data) {
      await db.rpc('repair_member_signup_profile');
      await db.rpc('complete_user_profile_from_intake');
      result = await db
        .from('users')
        .select(
          'user_id, first_name, last_name, email, role, officer_position, approved, status, removed_from_roster_at, pledge_class, majors, minors, phone_number, uid, pronouns, expected_graduation, house_membership, gender, race, sexual_orientation, living_type',
        )
        .eq('user_id', current.id)
        .maybeSingle();
    }
    if (result.data?.status === 'deleted' || result.data?.removed_from_roster_at) {
      await db.auth.signOut();
      return;
    }
    setProfile(result.data as Profile | null);
    setError(
      result.error?.message ||
        (!result.data
          ? 'Your account needs a member profile. Please contact a chapter officer.'
          : null),
    );
  }
  async function refreshProfile() {
    if (user) await loadProfile(user);
  }

  useEffect(() => {
    if (!supabase) {
      setError('Supabase environment variables are missing.');
      setLoading(false);
      return;
    }
    let live = true;
    async function initialize() {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase!.auth.getSession();
        if (!live) return;
        if (sessionError) throw sessionError;
        if (!session) {
          router.replace('/login');
          return;
        }
        setUser(session.user);
        await loadProfile(session.user);
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : 'Could not verify your session.');
      } finally {
        if (live) setLoading(false);
      }
    }
    void initialize();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setProfile(null);
        router.replace('/login');
      }
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, [router]);

  return (
    <Context.Provider value={{ user, profile, loading, error, refreshProfile }}>
      {children}
    </Context.Provider>
  );
}
