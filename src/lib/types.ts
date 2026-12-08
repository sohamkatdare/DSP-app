export type Profile = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  role: string | null;
  officer_position: string | null;
  approved: boolean | null;
  pledge_class?: string | null;
  majors?: string | null;
  minors?: string | null;
  phone_number?: string | null;
  alternate_email?: string | null;
  uid?: string | null;
  pronouns?: string | null;
  expected_graduation?: number | null;
  house_membership?: string | null;
  gender?: string | null;
  race?: string | null;
  sexual_orientation?: string | null;
  living_type?: string | null;
};
export type Event = {
  id: string;
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  point_value: number | null;
  point_type: string | null;
  is_registerable: boolean | null;
  available_to_pledges: boolean | null;
  status?: string | null;
  is_non_event?: boolean | null;
  code?: string | null;
  created_by?: string | null;
};
export type Appeal = {
  id: string;
  event_id: string;
  user_id: string;
  appeal_reason: string;
  picture_url?: string | null;
  status: 'pending' | 'approved' | 'denied';
  admin_response?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  event?: { title?: string; point_type?: string; point_value?: number } | null;
};
export type AccountDashboard = {
  profile?: Profile;
  events?: { id: string; title: string; date: string; point_value?: number; point_type?: string }[];
  appealable_events?: {
    id: string;
    title: string;
    date: string;
    point_value?: number;
    point_type?: string;
    host_name?: string;
  }[];
  user_appeals?: Appeal[];
  analytics?: {
    totalPoints?: number;
    rankInPledgeClass?: number;
    rankInFraternity?: number;
    eventsThisSemester?: number;
    currentStreak?: number;
    longestStreak?: number;
    totalInPledgeClass?: number;
    achievements?: string[];
    monthlyProgress?: { month: string; points?: number; events?: number }[];
    [key: string]: unknown;
  };
};
export type PointsDashboard = {
  user_points?: { total_points?: number; rank?: number; category_points?: Record<string, number> };
  leaderboard?: { name: string; total_points: number; rank: number }[];
};

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}
export function titleCase(value: string | null | undefined) {
  return (value || '').replaceAll('_', ' ').replace(/\b\w/g, (x) => x.toUpperCase());
}
