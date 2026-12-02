'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  ContactRound,
  Home,
  ListOrdered,
  LibraryBig,
  Megaphone,
  ChartPie,
  GraduationCap,
  LogOut,
  Menu,
  Newspaper,
  RefreshCw,
  Search,
  Shield,
  Trophy,
  UsersRound,
  Vote,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { requireSupabase } from '@/lib/supabase';
import {
  formatDate,
  titleCase,
  type AccountDashboard,
  type Appeal,
  type Event,
  type PointsDashboard,
  type Profile,
} from '@/lib/types';
import { VotingView } from '@/components/voting';
import { AccountSettings } from '@/components/account-settings';
import { RolePieChart } from '@/components/role-pie-chart';
import { MemberAnalytics } from '@/components/member-analytics';
import { BrandMark } from '@/components/brand-mark';
import { AccountAnalytics } from '@/components/account-analytics';
import { PointTracker } from '@/components/point-tracker';
import { OperationsCategories, type OrderedCategory } from '@/components/operations';
import { TestBankReview } from '@/components/test-bank-review';
import { TestBankLibrary } from '@/components/test-bank-library';
import { MarketingTools } from '@/components/marketing-tools';
import { CensusView } from '@/components/census-view';
import { PledgesView } from '@/components/pledges-view';
import { BidNightAdmin } from '@/components/bid-night-admin';

const memberNav = [
  { href: '/home', label: 'Overview', icon: Home },
  { href: '/events', label: 'Events', icon: CalendarDays },
  { href: '/attendance', label: 'Check in', icon: ClipboardCheck },
  { href: '/contacts', label: 'Contacts', icon: ContactRound },
  { href: '/test-bank', label: 'Test bank', icon: LibraryBig },
  { href: '/points', label: 'Points', icon: Trophy },
  { href: '/vote', label: 'Vote', icon: Vote },
];
const officerNav = [
  { href: '/officer', label: 'Overview', icon: Shield },
  { href: '/officer-events', label: 'Manage events', icon: CalendarDays },
  { href: '/reviews', label: 'Reviews', icon: ClipboardCheck },
  { href: '/members', label: 'Members', icon: UsersRound },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
];
const titles: Record<string, { eyebrow: string; title: string; subtitle: string }> = {
  home: { eyebrow: 'OVERVIEW', title: 'Good to see you', subtitle: '' },
  events: {
    eyebrow: 'CHAPTER CALENDAR',
    title: 'Events',
    subtitle: 'Explore what is coming up and keep track of your plans.',
  },
  contacts: {
    eyebrow: '',
    title: 'Chapter Directory',
    subtitle: '',
  },
  attendance: {
    eyebrow: 'EVENT CHECK IN',
    title: 'Mark your attendance',
    subtitle: 'Enter the code shared by your event host.',
  },
  points: {
    eyebrow: 'YOUR PROGRESS',
    title: 'Points & appeals',
    subtitle: 'See where you stand and resolve missing points.',
  },
  vote: {
    eyebrow: 'BID NIGHT',
    title: 'Vote',
    subtitle: 'See your eligibility and take part when voting opens.',
  },
  news: {
    eyebrow: 'LATEST FROM THE CHAPTER',
    title: 'News',
    subtitle: 'Catch up on the latest DSPatch.',
  },
  account: {
    eyebrow: 'YOUR DETAILS',
    title: 'Account',
    subtitle: 'Keep your member information up to date.',
  },
  officer: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Chapter operations',
    subtitle: 'A clear view of what needs your attention.',
  },
  'officer-events': {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Manage events',
    subtitle: 'Plan events and follow their approval status.',
  },
  reviews: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Reviews',
    subtitle: 'Resolve appeals and pending event requests.',
  },
  members: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Members',
    subtitle: 'Find member records and chapter participation.',
  },
  insights: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Insights',
    subtitle: 'See how the chapter is progressing.',
  },
  operations: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Operations',
    subtitle: 'Set the order of point categories.',
  },
  'test-bank': {
    eyebrow: 'CHAPTER RESOURCES',
    title: 'Test bank',
    subtitle: 'Browse approved study materials from the chapter.',
  },
  'test-bank-review': {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Test bank reviews',
    subtitle: 'Review study materials and award scholarship points.',
  },
  marketing: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Marketing',
    subtitle: 'Manage campaigns and the DSPatch link.',
  },
  census: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Census',
    subtitle: 'Understand chapter demographics.',
  },
  pledges: {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Pledges',
    subtitle: 'Manage prospective member records.',
  },
  'bid-night': {
    eyebrow: 'OFFICER WORKSPACE',
    title: 'Bid Night',
    subtitle: 'Manage voting and candidate decisions.',
  },
};
type Category = OrderedCategory;
type Data = {
  account: AccountDashboard;
  points: PointsDashboard;
  events: Event[];
  registrations: Set<string>;
  categories: Category[];
  newsletter: string;
};
const emptyData: Data = {
  account: {},
  points: {},
  events: [],
  registrations: new Set(),
  categories: [],
  newsletter: '',
};

export function Workspace({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <WorkspaceContent>{children}</WorkspaceContent>
    </AuthProvider>
  );
}
function WorkspaceContent({ children }: { children: React.ReactNode }) {
  const { user, profile, loading: authLoading, error: authError, refreshProfile } = useAuth();
  const [data, setData] = useState<Data>(emptyData);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const hasLoadedRef = useRef(false);
  const [notice, setNotice] = useState('');
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    if (!notice) return;
    setNoticeLeaving(false);
    const timeout = window.setTimeout(() => setNoticeLeaving(true), 4700);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    if (!notice || !noticeLeaving) return;
    const timeout = window.setTimeout(() => setNotice(''), 300);
    return () => window.clearTimeout(timeout);
  }, [notice, noticeLeaving]);
  const router = useRouter();
  const pathname = usePathname();
  const section = pathname.slice(1) || 'home';
  const isOfficer =
    profile?.role === 'admin' ||
    profile?.role === 'officer' ||
    profile?.role === 'president' ||
    Boolean(profile?.officer_position);
  const isLeader =
    profile?.role === 'admin' ||
    profile?.role === 'president' ||
    profile?.officer_position === 'president';
  const isOperations =
    profile?.role === 'admin' ||
    (profile?.role === 'officer' && profile.officer_position === 'vp_operations');
  const isScholarship =
    profile?.role === 'admin' ||
    profile?.role === 'president' ||
    ['vp_scholarship', 'scholarship', 'president'].includes(profile?.officer_position || '');
  const isMarketing =
    ['admin', 'president'].includes(profile?.role || '') ||
    ['historian', 'vp_marketing'].includes(profile?.officer_position || '');
  const isCensus = profile?.role === 'admin' || profile?.officer_position === 'vp_dei';
  const isPledgeEd =
    ['admin', 'president'].includes(profile?.role || '') ||
    profile?.officer_position === 'vp_pledge_ed';
  const isBidNight = profile?.role === 'admin' || profile?.officer_position === 'chancellor';
  const officerSection = [
    'officer',
    'officer-events',
    'reviews',
    'members',
    'insights',
    'operations',
    'test-bank-review',
    'marketing',
    'census',
    'pledges',
    'bid-night',
  ].includes(section);

  const load = useCallback(async () => {
    if (!user) return;
    if (hasLoadedRef.current) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const db = requireSupabase();
      const [account, points, events, registrations, categories, setting] = await Promise.all([
        db.rpc('get_account_dashboard'),
        db.rpc('get_points_dashboard'),
        db
          .from('events')
          .select(
            'id,title,description,start_time,end_time,location,point_value,point_type,is_registerable,available_to_pledges,status,code,created_by',
          )
          .eq('status', 'approved')
          .eq('is_non_event', false)
          .order('start_time', { ascending: true })
          .limit(150),
        db.from('event_registration').select('event_id').eq('user_id', user.id),
        db
          .from('point_categories')
          .select('id,name,display_name,threshold,is_active,sort_order')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        db.from('app_settings').select('value').eq('key', 'newsletter_url').maybeSingle(),
      ]);
      if (account.error) throw account.error;
      if (points.error) throw points.error;
      if (events.error) throw events.error;
      if (categories.error) throw categories.error;
      setData({
        account: (account.data || {}) as AccountDashboard,
        points: (points.data || {}) as PointsDashboard,
        events: (events.data || []) as Event[],
        registrations: new Set((registrations.data || []).map((row) => row.event_id)),
        categories: (categories.data || []) as Category[],
        newsletter: typeof setting.data?.value === 'string' ? setting.data.value : '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your chapter data.');
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);

  async function action(key: string, run: () => Promise<void>, success: string) {
    setBusy(key);
    setNotice('');
    try {
      await run();
      setNotice(success);
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Action failed. Please try again.');
    } finally {
      setBusy('');
    }
  }
  async function toggleRegistration(event: Event) {
    if (!user) return;
    await action(
      'registration-' + event.id,
      async () => {
        const db = requireSupabase();
        const registered = data.registrations.has(event.id);
        const result = registered
          ? await db
              .from('event_registration')
              .delete()
              .eq('user_id', user.id)
              .eq('event_id', event.id)
          : await db.from('event_registration').insert({ user_id: user.id, event_id: event.id });
        if (result.error) throw result.error;
      },
      data.registrations.has(event.id) ? 'Registration cancelled.' : 'You are registered.',
    );
  }
  async function signOut() {
    const { error } = await requireSupabase().auth.signOut();
    if (error) setNotice(error.message);
    else router.replace('/login');
  }
  if (authLoading) return <div className="center-screen">Loading your chapter…</div>;
  if (authError)
    return (
      <div className="center-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>{user ? 'Account needs attention' : 'Sign-in needs attention'}</CardTitle>
          </CardHeader>
          <CardContent>
            <p>{authError}</p>
            <div className="form-actions mt-4">
              <Button variant="outline" onClick={() => window.location.reload()}>
                Try again
              </Button>
              {user ? (
                <Button onClick={signOut}>Sign out</Button>
              ) : (
                <Button asChild>
                  <Link href="/login">Back to sign in</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  if (!user) return <div className="center-screen">Taking you to sign in…</div>;
  if (officerSection && !isOfficer)
    return (
      <div className="center-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Officer access required</CardTitle>
          </CardHeader>
          <CardContent>
            <p>This workspace is available to chapter officers.</p>
            <Button className="mt-4" asChild>
              <Link href="/home">Back to overview</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  if (section === 'operations' && !isOperations)
    return (
      <div className="center-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Operations access required</CardTitle>
          </CardHeader>
          <CardContent>
            <p>Category ordering is available to admins and the VP of Operations.</p>
            <Button className="mt-4" asChild>
              <Link href="/officer">Back to officer overview</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  if (section === 'test-bank-review' && !isScholarship)
    return (
      <div className="center-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Scholarship access required</CardTitle>
          </CardHeader>
          <CardContent>
            <p>Test bank reviews are available to scholarship officers, presidents, and admins.</p>
            <Button className="mt-4" asChild>
              <Link href="/officer">Back to officer overview</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  const positionPages: Record<string, boolean> = {
    marketing: isMarketing,
    census: isCensus,
    pledges: isPledgeEd,
    'bid-night': isBidNight,
  };
  if (section in positionPages && !positionPages[section])
    return (
      <div className="center-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Position access required</CardTitle>
          </CardHeader>
          <CardContent>
            <p>This tool is available to the assigned officer and chapter admins.</p>
            <Button className="mt-4" asChild>
              <Link href="/officer">Back to officer overview</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  const header = titles[section] || titles.home;
  const breadcrumbTitle = section === 'home' || section === 'officer' ? 'Overview' : header.title;
  const upcoming = data.events.filter((e) => new Date(e.end_time) > new Date());
  const displayName = profile?.first_name || user.email?.split('@')[0] || 'member';
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
        <div className="sidebar-top">
          <Link href="/home" className="sidebar-brand" onClick={() => setMobileMenu(false)}>
            <BrandMark />
            <span>
              <strong>Chapter Hub</strong>
              <small>DELTA SIGMA PI</small>
            </span>
          </Link>
          <button
            className="mobile-close"
            onClick={() => setMobileMenu(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
        <div className="sidebar-nav">
          <div className="nav-group">
            <p className="nav-label">MEMBER SPACE</p>
            {memberNav.map((item) => (
              <NavItem
                key={item.href}
                item={item}
                active={pathname === item.href}
                close={() => setMobileMenu(false)}
              />
            ))}
          </div>
          {isOfficer && (
            <div className="nav-group officer-group">
              <p className="nav-label">OFFICER SPACE</p>
              {officerNav.map((item) => (
                <NavItem
                  key={item.href}
                  item={item}
                  active={pathname === item.href}
                  close={() => setMobileMenu(false)}
                />
              ))}
              {isOperations && (
                <NavItem
                  item={{ href: '/operations', label: 'Operations', icon: ListOrdered }}
                  active={pathname === '/operations'}
                  close={() => setMobileMenu(false)}
                />
              )}
              {isScholarship && (
                <NavItem
                  item={{ href: '/test-bank-review', label: 'Test bank reviews', icon: LibraryBig }}
                  active={pathname === '/test-bank-review'}
                  close={() => setMobileMenu(false)}
                />
              )}
              {isMarketing && (
                <NavItem
                  item={{ href: '/marketing', label: 'Marketing', icon: Megaphone }}
                  active={pathname === '/marketing'}
                  close={() => setMobileMenu(false)}
                />
              )}
              {isCensus && (
                <NavItem
                  item={{ href: '/census', label: 'Census', icon: ChartPie }}
                  active={pathname === '/census'}
                  close={() => setMobileMenu(false)}
                />
              )}
              {isPledgeEd && (
                <NavItem
                  item={{ href: '/pledges', label: 'Pledges', icon: GraduationCap }}
                  active={pathname === '/pledges'}
                  close={() => setMobileMenu(false)}
                />
              )}
              {isBidNight && (
                <NavItem
                  item={{ href: '/bid-night', label: 'Bid Night', icon: Vote }}
                  active={pathname === '/bid-night'}
                  close={() => setMobileMenu(false)}
                />
              )}
            </div>
          )}
        </div>
        <div className="sidebar-bottom">
          <Link
            href="/account"
            className={`sidebar-profile ${section === 'account' ? 'active' : ''}`}
            aria-label="Open your account"
            aria-current={section === 'account' ? 'page' : undefined}
            onClick={() => setMobileMenu(false)}
          >
            <span className="avatar">{displayName.slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>
                {profile?.first_name || displayName} {profile?.last_name}
              </strong>
              <small>{titleCase(profile?.officer_position || profile?.role || 'Member')}</small>
            </span>
          </Link>
          <button className="signout" onClick={signOut}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>
      <button
        className={`mobile-overlay ${mobileMenu ? 'open' : ''}`}
        aria-label="Close navigation"
        aria-hidden={!mobileMenu}
        tabIndex={mobileMenu ? 0 : -1}
        onClick={() => setMobileMenu(false)}
      />
      <div className="main-area">
        <header className="topbar">
          <button
            className="menu-button"
            aria-label="Open navigation"
            onClick={() => setMobileMenu(true)}
          >
            <Menu size={22} />
          </button>
          <span className="topbar-crumb">
            Chapter Hub <ChevronRight size={14} /> {officerSection ? 'Officer / ' : ''}
            {breadcrumbTitle}
          </span>
          <div className="topbar-right">
            <span className="topbar-status">
              <span /> Connected to your chapter
            </span>
            <Link
              href="/account"
              className="topbar-avatar"
              aria-label="Open your account"
              aria-current={section === 'account' ? 'page' : undefined}
            >
              {displayName.slice(0, 1).toUpperCase()}
            </Link>
          </div>
        </header>
        <main className="page-content">
          {children}
          <div className="page-heading">
            <div>
              <p className="eyebrow">{header.eyebrow}</p>
              <h1>{section === 'home' ? `${header.title}, ${displayName}.` : header.title}</h1>
              {header.subtitle && <p className="muted">{header.subtitle}</p>}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load()}
              disabled={loading || refreshing}
            >
              <RefreshCw
                size={15}
                className={refreshing ? 'animate-spin motion-reduce:animate-none' : undefined}
              />{' '}
              Refresh
            </Button>
          </div>
          {notice && (
            <div className={`notice ${noticeLeaving ? 'leaving' : ''}`} role="status">
              {notice}
              <button aria-label="Dismiss" onClick={() => setNoticeLeaving(true)}>
                <X size={16} />
              </button>
            </div>
          )}
          {loading ? (
            <div className="loading-card">Loading chapter data…</div>
          ) : error ? (
            <div className="error-card">
              <h2>We couldn’t load this page</h2>
              <p>{error}</p>
              <Button onClick={() => void load()}>Try again</Button>
            </div>
          ) : (
            <>
              {section === 'home' && <HomeView data={data} profile={profile} upcoming={upcoming} />}
              {section === 'events' && (
                <EventsView
                  data={data}
                  profile={profile}
                  onRegister={toggleRegistration}
                  busy={busy}
                />
              )}
              {section === 'attendance' && (
                <AttendanceView
                  userId={user.id}
                  profile={profile}
                  onNotice={setNotice}
                  reload={load}
                />
              )}
              {section === 'points' && (
                <PointsView
                  data={data}
                  profile={profile}
                  userId={user.id}
                  reload={load}
                  onNotice={setNotice}
                />
              )}
              {section === 'vote' && (
                <VotingView
                  userId={user.id}
                  role={profile?.role || null}
                  rushPoints={Number(data.points.user_points?.category_points?.rush || 0)}
                  rushThreshold={
                    data.categories.find((category) => category.name === 'rush')?.threshold ?? null
                  }
                  onNotice={setNotice}
                />
              )}
              {section === 'news' && <NewsView url={data.newsletter} />}
              {section === 'contacts' && <ContactsView />}
              {section === 'account' && (
                <AccountView
                  data={data}
                  profile={profile}
                  refresh={refreshProfile}
                  onNotice={setNotice}
                />
              )}
              {section === 'officer' && (
                <OfficerView
                  profile={profile}
                  isLeader={isLeader}
                  isOperations={isOperations}
                  isScholarship={isScholarship}
                  isMarketing={isMarketing}
                  isCensus={isCensus}
                  isPledgeEd={isPledgeEd}
                  isBidNight={isBidNight}
                />
              )}
              {section === 'officer-events' && (
                <OfficerEventsView
                  userId={user.id}
                  profile={profile}
                  categories={data.categories}
                  onNotice={setNotice}
                />
              )}
              {section === 'reviews' && (
                <ReviewsView userId={user.id} isLeader={isLeader} onNotice={setNotice} />
              )}
              {section === 'members' && <MembersView />}
              {section === 'insights' && <InsightsView />}
              {section === 'operations' && (
                <OperationsCategories
                  categories={data.categories}
                  reload={load}
                  onNotice={setNotice}
                />
              )}
              {section === 'test-bank' && <TestBankLibrary userId={user.id} onNotice={setNotice} />}
              {section === 'test-bank-review' && <TestBankReview onNotice={setNotice} />}
              {section === 'marketing' && (
                <MarketingTools userId={user.id} onNotice={setNotice} reload={load} />
              )}
              {section === 'census' && <CensusView />}
              {section === 'pledges' && <PledgesView userId={user.id} onNotice={setNotice} />}
              {section === 'bid-night' && <BidNightAdmin userId={user.id} onNotice={setNotice} />}
            </>
          )}
        </main>
      </div>
      <nav className="mobile-bottom" aria-label="Primary navigation">
        {memberNav
          .filter((x) => ['/home', '/events', '/attendance', '/points', '/vote'].includes(x.href))
          .map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={pathname === item.href ? 'active' : ''}
            >
              <item.icon size={19} />
              <span>{item.label}</span>
            </Link>
          ))}
      </nav>
    </div>
  );
}
function NavItem({
  item,
  active,
  close,
}: {
  item: { href: string; label: string; icon: typeof Home };
  active: boolean;
  close: () => void;
}) {
  return (
    <Link href={item.href} onClick={close} className={`nav-item ${active ? 'active' : ''}`}>
      <item.icon size={19} />
      <span>{item.label}</span>
      {active && <span className="nav-active-dot" />}
    </Link>
  );
}
function SectionTitle({
  kicker,
  title,
  href,
  action,
}: {
  kicker?: string;
  title: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {kicker && <p className="eyebrow">{kicker}</p>}
        <h2>{title}</h2>
      </div>
      {href && (
        <Link href={href} className="section-link">
          {action || 'View all'} <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}
function EventList({
  events,
  registrations,
  profile,
  onRegister,
  busy,
}: {
  events: Event[];
  registrations: Set<string>;
  profile: Profile | null;
  onRegister?: (event: Event) => void;
  busy?: string;
}) {
  if (!events.length)
    return (
      <div className="empty-state">
        <CalendarDays size={28} />
        <h3>No events here yet</h3>
        <p>Check back soon for upcoming chapter events.</p>
      </div>
    );
  return (
    <div className="event-list">
      {events.map((event) => {
        const registerable =
          event.is_registerable &&
          new Date(event.start_time) > new Date() &&
          profile?.role !== 'alumni' &&
          profile?.role !== 'abroad' &&
          (profile?.role !== 'pledge' || event.available_to_pledges);
        return (
          <article key={event.id} className="event-row">
            <div className="date-tile">
              <strong>
                {new Intl.DateTimeFormat('en-US', {
                  timeZone: 'America/New_York',
                  day: '2-digit',
                }).format(new Date(event.start_time))}
              </strong>
              <span>
                {new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short' })
                  .format(new Date(event.start_time))
                  .toUpperCase()}
              </span>
            </div>
            <div className="event-details">
              <div className="event-meta">
                <span>{titleCase(event.point_type || 'Chapter')}</span>
                <span>·</span>
                <span>{event.point_value || 0} pts</span>
              </div>
              <h3>{event.title}</h3>
              <p>
                <Clock3 size={14} /> {formatDate(event.start_time)}{' '}
                {event.location && <> · {event.location}</>}
              </p>
            </div>
            {registerable && onRegister && (
              <Button
                variant={registrations.has(event.id) ? 'outline' : 'default'}
                size="sm"
                disabled={busy === 'registration-' + event.id}
                onClick={() => onRegister(event)}
              >
                {registrations.has(event.id) ? 'Registered' : 'Register'}
              </Button>
            )}
          </article>
        );
      })}
    </div>
  );
}
function HomeView({
  data,
  profile,
  upcoming,
}: {
  data: Data;
  profile: Profile | null;
  upcoming: Event[];
}) {
  const total = data.points.user_points?.total_points || 0;
  const pending = data.account.user_appeals?.filter((a) => a.status === 'pending').length || 0;
  return (
    <div className="content-stack">
      <div className="hero-card">
        <div>
          <p className="eyebrow light">YOUR NEXT EVENT</p>
          <h2>{upcoming[0]?.title || 'Your next opportunity awaits'}</h2>
          <p>
            {upcoming[0]
              ? `${formatDate(upcoming[0].start_time)}${upcoming[0].location ? ` · ${upcoming[0].location}` : ''}`
              : 'Explore upcoming events and keep your progress moving.'}
          </p>
          <Button variant="secondary" asChild>
            <Link href="/events">
              Explore events <ArrowRight size={16} />
            </Link>
          </Button>
        </div>
        <div className="hero-art">
          <span>Δ</span>
          <span>Σ</span>
          <span>Π</span>
        </div>
      </div>
      <div className="stats-grid">
        <Metric label="TOTAL POINTS" value={String(total)} icon={Trophy} />
        <Metric
          label="YOUR RANK"
          value={data.points.user_points?.rank ? `#${data.points.user_points.rank}` : '—'}
          icon={BarChart3}
        />
        <Metric label="UPCOMING EVENTS" value={String(upcoming.length)} icon={CalendarDays} />
      </div>
      <div className="dashboard-grid">
        <Card>
          <CardContent className="panel-content">
            <SectionTitle kicker="COMING UP" title="Events for you" href="/events" />
            <EventList
              events={upcoming.slice(0, 3)}
              registrations={data.registrations}
              profile={profile}
            />
          </CardContent>
        </Card>
        <div className="side-stack">
          <Card>
            <CardContent className="panel-content">
              <SectionTitle kicker="QUICK ACTION" title="Check in" />
              <p className="muted">Have an event code? Mark your attendance here.</p>
              <Button asChild className="mt-5">
                <Link href="/attendance">
                  Enter a code <ArrowRight size={16} />
                </Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="panel-content">
              <SectionTitle kicker="YOUR RECORD" title="Points & appeals" />
              <p className="muted">
                {pending
                  ? `${pending} appeal${pending === 1 ? '' : 's'} awaiting review.`
                  : 'Review your progress and any missing points.'}
              </p>
              <Button variant="outline" asChild className="mt-5">
                <Link href="/points">
                  See your progress <ArrowRight size={16} />
                </Link>
              </Button>
            </CardContent>
          </Card>
          <NewsView url={data.newsletter} compact />
        </div>
      </div>
    </div>
  );
}
function Metric({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail?: string;
  icon: typeof Trophy;
}) {
  return (
    <Card className="metric-card">
      <CardContent>
        <div className="metric-icon">
          <Icon size={19} />
        </div>
        <p className="eyebrow">{label}</p>
        <strong>{value}</strong>
        {detail && <p className="muted">{detail}</p>}
      </CardContent>
    </Card>
  );
}
function EventsView({
  data,
  profile,
  onRegister,
  busy,
}: {
  data: Data;
  profile: Profile | null;
  onRegister: (event: Event) => void;
  busy: string;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('upcoming');
  const [type, setType] = useState('all');
  const types = [...new Set(data.events.map((e) => e.point_type).filter(Boolean))] as string[];
  const filtered = data.events.filter((e) => {
    const upcoming = new Date(e.end_time) >= new Date();
    return (
      (filter === 'all' || (filter === 'upcoming' ? upcoming : !upcoming)) &&
      (type === 'all' || e.point_type === type) &&
      `${e.title} ${e.location || ''}`.toLowerCase().includes(query.toLowerCase()) &&
      (profile?.role !== 'pledge' || (upcoming && e.available_to_pledges))
    );
  });
  return (
    <div className="content-stack">
      <Card>
        <CardContent className="filter-bar">
          <div className="search-box">
            <Search size={18} />
            <Input
              aria-label="Search events"
              placeholder="Search events or locations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            aria-label="Event timing"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
            <option value="all">All events</option>
          </select>
          <select
            aria-label="Point category"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="all">All categories</option>
            {types.map((x) => (
              <option key={x} value={x}>
                {titleCase(x)}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="panel-content">
          <SectionTitle
            kicker="CHAPTER CALENDAR"
            title={`${filtered.length} event${filtered.length === 1 ? '' : 's'}`}
          />
          <EventList
            events={filtered}
            registrations={data.registrations}
            profile={profile}
            onRegister={onRegister}
            busy={busy}
          />
        </CardContent>
      </Card>
    </div>
  );
}
function AttendanceView({
  userId,
  profile,
  onNotice,
  reload,
}: {
  userId: string;
  profile: Profile | null;
  onNotice: (s: string) => void;
  reload: () => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  async function checkIn(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    onNotice('');
    try {
      if (profile?.role === 'alumni' || profile?.role === 'abroad')
        throw new Error('Check-in is unavailable for your member role.');
      const db = requireSupabase();
      const { data: event, error } = await db
        .from('events')
        .select('id,title,start_time,end_time,status')
        .eq('code', code.trim().toUpperCase())
        .eq('status', 'approved')
        .maybeSingle();
      if (error) throw error;
      if (!event) throw new Error('That code was not found. Check it with the event host.');
      const now = Date.now();
      if (now < new Date(event.start_time).getTime())
        throw new Error('Check-in opens when the event starts.');
      if (now > new Date(event.end_time).getTime())
        throw new Error('Check-in has closed for this event.');
      const inserted = await db.from('event_attendance').insert({
        event_id: event.id,
        user_id: userId,
        scanned_by: userId,
        attended_at: new Date().toISOString(),
      });
      if (inserted.error) {
        if (inserted.error.code === '23505')
          throw new Error('You are already checked in for this event.');
        throw inserted.error;
      }
      setCode('');
      onNotice(`You're checked in for ${event.title}.`);
      await reload();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not check in.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="two-col">
      <Card>
        <CardContent className="panel-content">
          <div className="big-icon">
            <ClipboardCheck size={26} />
          </div>
          <h2>Have a check-in code?</h2>
          <p className="muted">
            Your host will share a code during the event. Enter it here to record your attendance.
          </p>
          <form className="stack-form" onSubmit={checkIn}>
            <label>
              Event code
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={12}
                placeholder="ENTER CODE"
                required
              />
            </label>
            <Button disabled={busy || !code.trim()}>
              {busy ? 'Checking…' : 'Check in'} <ArrowRight size={16} />
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="panel-content">
          <p className="eyebrow">HOW IT WORKS</p>
          <h2>Steps</h2>
          <div className="steps">
            <div>
              <span>01</span>
              <p>Attend your chapter event.</p>
            </div>
            <div>
              <span>02</span>
              <p>Ask the host for the check-in code.</p>
            </div>
            <div>
              <span>03</span>
              <p>Enter it while the event is in progress.</p>
            </div>
          </div>
          <p className="muted">
            Missing points after an event? You can submit an appeal from{' '}
            <Link href="/points" className="inline-link">
              Points
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
function PointsView({
  data,
  profile,
  userId,
  reload,
  onNotice,
}: {
  data: Data;
  profile: Profile | null;
  userId: string;
  reload: () => Promise<void>;
  onNotice: (s: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAllAppealable, setShowAllAppealable] = useState(false);
  const [showAllAppeals, setShowAllAppeals] = useState(false);
  const points = data.points.user_points?.category_points || {};
  const appealable = [...(data.account.appealable_events || [])].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.id.localeCompare(a.id),
  );
  const appeals = data.account.user_appeals || [];
  const categories = data.categories.length
    ? data.categories
    : Object.keys(points).map((name) => ({
        name,
        display_name: titleCase(name),
        threshold: 0,
        is_active: true,
      }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      const { error } = await requireSupabase()
        .from('point_appeal')
        .insert({
          event_id: selected,
          user_id: userId,
          appeal_reason: reason.trim(),
          picture_url: evidence.trim() || null,
          status: 'pending',
        });
      if (error) throw error;
      setDialogOpen(false);
      setReason('');
      setEvidence('');
      onNotice('Your appeal was submitted for officer review.');
      await reload();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not submit appeal.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="content-stack">
      <div className="stats-grid">
        <Metric
          label="TOTAL POINTS"
          value={String(data.points.user_points?.total_points || 0)}
          detail="Current semester"
          icon={Trophy}
        />
        <Metric
          label="CHAPTER RANK"
          value={data.points.user_points?.rank ? `#${data.points.user_points.rank}` : '—'}
          detail="Your current place"
          icon={BarChart3}
        />
        <Metric
          label="OPEN APPEALS"
          value={String(appeals.filter((a) => a.status === 'pending').length)}
          detail="Awaiting review"
          icon={Clock3}
        />
      </div>
      <div className="dashboard-grid">
        <Card>
          <CardContent className="panel-content">
            <SectionTitle kicker="CUMULATIVE PROGRESS" title="Your points" />
            <PointTracker categories={categories} points={data.points} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="panel-content">
            <SectionTitle kicker="CHAPTER STANDINGS" title="Leaderboard" />
            <div className="leaderboard">
              {(data.points.leaderboard || []).map((row) => (
                <div key={`${row.rank}-${row.name}`}>
                  <span className="rank">{String(row.rank).padStart(2, '0')}</span>
                  <strong>{row.name}</strong>
                  <span>{row.total_points} pts</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
      {profile?.role !== 'pledge' && (
        <div className="dashboard-grid">
          <Card>
            <CardContent className="panel-content">
              <SectionTitle kicker="MISSING SOMETHING?" title="Appealable events" />
              <p className="muted">
                If you attended an event but did not receive points, tell an officer what happened.
              </p>
              <div className="appeal-list" id="appealable-events-list">
                {appealable.length ? (
                  (showAllAppealable ? appealable : appealable.slice(0, 10)).map((event) => (
                    <div className="appeal-row" key={event.id}>
                      <div>
                        <strong>{event.title}</strong>
                        <p>
                          {formatDate(event.date)} · {event.point_value || 0} points
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelected(event.id);
                          setDialogOpen(true);
                        }}
                      >
                        Appeal
                      </Button>
                    </div>
                  ))
                ) : (
                  <p className="muted">No events are eligible for an appeal right now.</p>
                )}
              </div>
              {appealable.length > 10 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="appeal-list-toggle"
                  aria-expanded={showAllAppealable}
                  aria-controls="appealable-events-list"
                  onClick={() => setShowAllAppealable((current) => !current)}
                >
                  {showAllAppealable ? 'Show fewer' : `Show all ${appealable.length} events`}
                </Button>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="panel-content">
              <SectionTitle kicker="FOLLOW UP" title="Your appeals" />
              <div className="appeal-list" id="your-appeals-list">
                {appeals.length ? (
                  (showAllAppeals ? appeals : appeals.slice(0, 10)).map((appeal) => (
                    <div className="appeal-row" key={appeal.id}>
                      <div>
                        <strong>{appeal.event?.title || 'Event appeal'}</strong>
                        <p>{formatDate(appeal.created_at)}</p>
                        {appeal.admin_response && <p>{appeal.admin_response}</p>}
                      </div>
                      <StatusBadge status={appeal.status} />
                    </div>
                  ))
                ) : (
                  <p className="muted">You have not submitted an appeal.</p>
                )}
              </div>
              {appeals.length > 10 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="appeal-list-toggle"
                  aria-expanded={showAllAppeals}
                  aria-controls="your-appeals-list"
                  onClick={() => setShowAllAppeals((current) => !current)}
                >
                  {showAllAppeals ? 'Show fewer' : `Show all ${appeals.length} appeals`}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!busy) setDialogOpen(open);
        }}
      >
        <DialogContent>
          <p className="eyebrow">POINT APPEAL</p>
          <DialogTitle>Tell us what happened</DialogTitle>
          <DialogDescription>
            An officer will review your request for{' '}
            {appealable.find((x) => x.id === selected)?.title || 'this event'}.
          </DialogDescription>
          <form className="stack-form" onSubmit={submit}>
            <label>
              Reason
              <textarea
                required
                minLength={10}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain what you did at the event and who you were with. Include names if you can."
              />
            </label>
            <label>
              Evidence URL (optional)
              <Input
                type="url"
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="https://…"
              />
            </label>
            <div className="form-actions">
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button disabled={busy}>{busy ? 'Submitting…' : 'Submit appeal'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function StatusBadge({ status }: { status: string }) {
  return <Badge className={`status ${status}`}>{titleCase(status)}</Badge>;
}
function NewsView({ url, compact = false }: { url: string; compact?: boolean }) {
  return (
    <Card>
      <CardContent className="panel-content">
        <div className={compact ? 'news-card compact' : 'news-card'}>
          {!compact && (
            <div className="big-icon">
              <Newspaper size={26} />
            </div>
          )}
          <p className="eyebrow">DSPATCH</p>
          <h2>Your chapter newsletter</h2>
          <p className="muted">Updates, opportunities, and stories from the chapter.</p>
          {url ? (
            <Button asChild variant={compact ? 'outline' : 'default'}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                Read the latest issue <ArrowRight size={16} />
              </a>
            </Button>
          ) : (
            <p className="muted">No newsletter is available yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
const contactsSheetUrl =
  'https://docs.google.com/spreadsheets/d/1aHfAopoL9qPSZH7_QJ3mJUlAdOdCCXJ-pt-YXplsUPw/edit?gid=1506253953#gid=1506253953';
const contactsEmbedUrl =
  'https://docs.google.com/spreadsheets/d/1aHfAopoL9qPSZH7_QJ3mJUlAdOdCCXJ-pt-YXplsUPw/preview?gid=1506253953';

function ContactsView() {
  return (
    <Card>
      <CardContent className="panel-content contacts-panel">
        <iframe
          className="contacts-frame"
          src={contactsEmbedUrl}
          title="Chapter contacts Google Sheet"
          loading="lazy"
        />
        <br></br>
        <Button asChild variant="outline" size="sm">
          <a href={contactsSheetUrl} target="_blank" rel="noopener noreferrer">
            Open in Google Sheets <ArrowRight size={15} />
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}
function AccountView({
  data,
  profile,
  refresh,
  onNotice,
}: {
  data: Data;
  profile: Profile | null;
  refresh: () => Promise<void>;
  onNotice: (s: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [first, setFirst] = useState(profile?.first_name || '');
  const [last, setLast] = useState(profile?.last_name || '');
  const [majors, setMajors] = useState(profile?.majors || '');
  const [minors, setMinors] = useState(profile?.minors || '');
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    try {
      const { error } = await requireSupabase()
        .from('users')
        .update({
          first_name: first.trim(),
          last_name: last.trim(),
          majors: majors.trim() || null,
          minors: minors.trim() || null,
        })
        .eq('user_id', profile.user_id);
      if (error) throw error;
      await refresh();
      setEditing(false);
      onNotice('Your profile was updated.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="content-stack">
      <div className="two-col">
        <Card>
          <CardContent className="panel-content">
            <div className="profile-hero">
              <span className="avatar large">{(profile?.first_name || 'M')[0]}</span>
              <div>
                <p className="eyebrow">MEMBER PROFILE</p>
                <h2>
                  {profile?.first_name} {profile?.last_name}
                </h2>
                <p>{profile?.email}</p>
              </div>
            </div>
            <div className="profile-fields">
              <div>
                <span>Role</span>
                <strong>{titleCase(profile?.role || 'Member')}</strong>
              </div>
              <div>
                <span>Officer position</span>
                <strong>
                  {profile?.officer_position ? titleCase(profile.officer_position) : '—'}
                </strong>
              </div>
              <div>
                <span>Pledge class</span>
                <strong>{profile?.pledge_class || '—'}</strong>
              </div>
              <div>
                <span>Status</span>
                <StatusBadge status={profile?.approved ? 'approved' : 'pending'} />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="panel-content">
            <SectionTitle kicker="PERSONAL DETAILS" title="Your information" />
            {editing ? (
              <form className="stack-form" onSubmit={save}>
                <div className="form-grid">
                  <label>
                    First name
                    <Input value={first} onChange={(e) => setFirst(e.target.value)} required />
                  </label>
                  <label>
                    Last name
                    <Input value={last} onChange={(e) => setLast(e.target.value)} required />
                  </label>
                </div>
                <label>
                  Majors
                  <Input value={majors} onChange={(e) => setMajors(e.target.value)} />
                </label>
                <label>
                  Minors
                  <Input value={minors} onChange={(e) => setMinors(e.target.value)} />
                </label>
                <div className="form-actions">
                  <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                  <Button disabled={busy}>Save changes</Button>
                </div>
              </form>
            ) : (
              <>
                <div className="profile-fields">
                  <div>
                    <span>Majors</span>
                    <strong>{profile?.majors || '—'}</strong>
                  </div>
                  <div>
                    <span>Minors</span>
                    <strong>{profile?.minors || '—'}</strong>
                  </div>
                  <div>
                    <span>Phone</span>
                    <strong>{profile?.phone_number || '—'}</strong>
                  </div>
                </div>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  Edit details
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <AccountAnalytics
        profile={profile}
        account={data.account}
        points={data.points}
        categories={data.categories}
      />
      <AccountSettings userId={profile?.user_id || ''} onNotice={onNotice} />
    </div>
  );
}
function OfficerView({
  profile,
  isLeader,
  isOperations,
  isScholarship,
  isMarketing,
  isCensus,
  isPledgeEd,
  isBidNight,
}: {
  profile: Profile | null;
  isLeader: boolean;
  isOperations: boolean;
  isScholarship: boolean;
  isMarketing: boolean;
  isCensus: boolean;
  isPledgeEd: boolean;
  isBidNight: boolean;
}) {
  return (
    <div className="content-stack">
      <div className="hero-card officer-hero">
        <div>
          <p className="eyebrow light">OFFICER WORKSPACE</p>
          <h2>Lead with clarity.</h2>
          <p>Review what needs attention and keep your chapter moving.</p>
        </div>
        <Shield size={100} className="hero-shield" />
      </div>
      <div className="stats-grid">
        <Card className="action-card">
          <CardContent>
            <CalendarDays size={24} />
            <h2>Manage events</h2>
            <p>Create events and follow their approval status.</p>
            <Button variant="outline" asChild>
              <Link href="/officer-events">
                Manage events <ArrowRight size={16} />
              </Link>
            </Button>
          </CardContent>
        </Card>
        <Card className="action-card">
          <CardContent>
            <ClipboardCheck size={24} />
            <h2>Reviews</h2>
            <p>Handle point appeals{isLeader ? ' and event approvals' : ''}.</p>
            <Button variant="outline" asChild>
              <Link href="/reviews">
                Open queue <ArrowRight size={16} />
              </Link>
            </Button>
          </CardContent>
        </Card>
        <Card className="action-card">
          <CardContent>
            <UsersRound size={24} />
            <h2>Members</h2>
            <p>Find member details and chapter roles.</p>
            <Button variant="outline" asChild>
              <Link href="/members">
                Find members <ArrowRight size={16} />
              </Link>
            </Button>
          </CardContent>
        </Card>
        <Card className="action-card">
          <CardContent>
            <BarChart3 size={24} />
            <h2>Insights</h2>
            <p>See chapter participation at a glance.</p>
            <Button variant="outline" asChild>
              <Link href="/insights">
                View insights <ArrowRight size={16} />
              </Link>
            </Button>
          </CardContent>
        </Card>
        {isOperations && (
          <Card className="action-card">
            <CardContent>
              <ListOrdered size={24} />
              <h2>Operations</h2>
              <p>Set the order of point categories.</p>
              <Button variant="outline" asChild>
                <Link href="/operations">
                  Open operations <ArrowRight size={16} />
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}
        {isScholarship && (
          <Card className="action-card">
            <CardContent>
              <LibraryBig size={24} />
              <h2>Test bank reviews</h2>
              <p>Review materials and award scholarship points.</p>
              <Button variant="outline" asChild>
                <Link href="/test-bank-review">
                  Review submissions <ArrowRight size={16} />
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}
        {isMarketing && (
          <OfficerToolCard
            href="/marketing"
            title="Marketing"
            description="Manage campaigns and the DSPatch link."
            icon={Megaphone}
          />
        )}
        {isCensus && (
          <OfficerToolCard
            href="/census"
            title="Census"
            description="Review chapter demographics."
            icon={ChartPie}
          />
        )}
        {isPledgeEd && (
          <OfficerToolCard
            href="/pledges"
            title="Pledges"
            description="Manage prospective members."
            icon={GraduationCap}
          />
        )}
        {isBidNight && (
          <OfficerToolCard
            href="/bid-night"
            title="Bid Night"
            description="Manage voting sessions and decisions."
            icon={Vote}
          />
        )}
      </div>
      <Card>
        <CardContent className="panel-content">
          <p className="eyebrow">YOUR POSITION</p>
          <h2>{titleCase(profile?.officer_position || profile?.role || 'Officer')}</h2>
          <p className="muted">
            Available actions are based on your chapter role and enforced by the existing database
            policies.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
function OfficerToolCard({
  href,
  title,
  description,
  icon: Icon,
}: {
  href: string;
  title: string;
  description: string;
  icon: typeof Vote;
}) {
  return (
    <Card className="action-card">
      <CardContent>
        <Icon size={24} />
        <h2>{title}</h2>
        <p>{description}</p>
        <Button variant="outline" asChild>
          <Link href={href}>
            Open {title} <ArrowRight size={16} />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
function OfficerEventsView({
  userId,
  profile,
  categories,
  onNotice,
}: {
  userId: string;
  profile: Profile | null;
  categories: Category[];
  onNotice: (s: string) => void;
}) {
  const [events, setEvents] = useState<Event[]>([]);
  const isAdmin = profile?.role === 'admin';
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [pointType, setPointType] = useState('');
  const [registerable, setRegisterable] = useState(true);
  const [pledges, setPledges] = useState(true);
  const load = useCallback(async () => {
    let query = requireSupabase()
      .from('events')
      .select(
        'id,title,start_time,end_time,location,point_value,point_type,status,description,is_registerable,available_to_pledges,code,created_by',
      );
    if (!isAdmin) query = query.eq('created_by', userId);
    const { data, error } = await query.order('start_time', { ascending: false }).limit(100);
    if (error) onNotice(error.message);
    else setEvents((data || []) as Event[]);
  }, [userId, isAdmin, onNotice]);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (new Date(end) <= new Date(start)) throw new Error('End time must be after start time.');
      const { error } = await requireSupabase()
        .from('events')
        .insert({
          title: title.trim(),
          description: description.trim(),
          location: location.trim(),
          point_type: pointType || 'No Point',
          point_value: pointType ? 1 : 0,
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
          created_by: userId,
          created_by_position: profile?.officer_position || null,
          is_registerable: registerable,
          available_to_pledges: pledges,
          is_non_event: false,
          status: 'pending',
        });
      if (error) throw error;
      setTitle('');
      setDescription('');
      setLocation('');
      setStart('');
      setEnd('');
      setPointType('');
      onNotice('Event submitted for approval.');
      await load();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not create event.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteEvent() {
    if (!isAdmin || !selectedEvent) return;
    setDeleting(true);
    try {
      const { error } = await requireSupabase().rpc('admin_delete_event', {
        p_event_id: selectedEvent.id,
      });
      if (error) throw error;
      setSelectedEvent(null);
      setConfirmDelete(false);
      onNotice('Event deleted. Remove its Google Calendar entry separately if it was published.');
      await load();
    } catch (cause) {
      onNotice(
        typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 'PGRST202'
          ? 'Event deletion is not enabled in Supabase yet. Apply the admin_delete_event database migration.'
          : cause instanceof Error
            ? cause.message
            : 'Could not delete event.',
      );
    } finally {
      setDeleting(false);
    }
  }
  return (
    <div className="dashboard-grid">
      <Card>
        <CardContent className="panel-content">
          <SectionTitle kicker="CREATE AN EVENT" title="Plan something new" />
          <p className="muted">
            New events enter the existing approval queue before members can see them.
          </p>
          <form className="stack-form" onSubmit={create}>
            <label>
              Event title
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event name"
              />
            </label>
            <label>
              Description
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What should members know?"
              />
            </label>
            <label>
              Location
              <Input
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Where is it happening?"
              />
            </label>
            <div className="form-grid">
              <label>
                Starts
                <Input
                  required
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                Ends
                <Input
                  required
                  type="datetime-local"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <label>
              Point category
              <select value={pointType} onChange={(e) => setPointType(e.target.value)}>
                <option value="">No points</option>
                {categories.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.display_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={registerable}
                onChange={(e) => setRegisterable(e.target.checked)}
              />{' '}
              Members can register
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={pledges}
                onChange={(e) => setPledges(e.target.checked)}
              />{' '}
              Available to pledges
            </label>
            <Button disabled={busy}>
              {busy ? 'Submitting…' : 'Submit for approval'} <ArrowRight size={16} />
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="panel-content">
          <SectionTitle
            kicker={isAdmin ? 'CHAPTER EVENTS' : 'YOUR EVENTS'}
            title="Recently created"
          />
          <div className="appeal-list">
            {events.length ? (
              events.map((event) => (
                <button
                  type="button"
                  className="appeal-row event-detail-trigger"
                  key={event.id}
                  onClick={() => {
                    setSelectedEvent(event);
                    setConfirmDelete(false);
                  }}
                >
                  <div>
                    <strong>{event.title}</strong>
                    <p>{formatDate(event.start_time)}</p>
                  </div>
                  <span className="event-row-end">
                    <StatusBadge status={event.status || 'pending'} />
                    <ChevronRight size={17} aria-hidden="true" />
                  </span>
                </button>
              ))
            ) : (
              <p className="muted">
                {isAdmin ? 'No events found.' : 'You have not created an event yet.'}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(selectedEvent)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setSelectedEvent(null);
            setConfirmDelete(false);
          }
        }}
      >
        <DialogContent>
          {selectedEvent && (
            <>
              <p className="eyebrow">EVENT DETAILS</p>
              <DialogTitle>{selectedEvent.title}</DialogTitle>
              <DialogDescription>
                {formatDate(selectedEvent.start_time)} ·{' '}
                {selectedEvent.location || 'Location not set'}
              </DialogDescription>
              <div className="event-detail-list">
                <div>
                  <span>Status</span>
                  <StatusBadge status={selectedEvent.status || 'pending'} />
                </div>
                <div>
                  <span>Ends</span>
                  <strong>{formatDate(selectedEvent.end_time)}</strong>
                </div>
                <div>
                  <span>Point category</span>
                  <strong>{titleCase(selectedEvent.point_type || 'No points')}</strong>
                </div>
                <div>
                  <span>Points</span>
                  <strong>{selectedEvent.point_value || 0}</strong>
                </div>
                <div>
                  <span>Check-in code</span>
                  <strong className="event-code">{selectedEvent.code || 'Not assigned yet'}</strong>
                </div>
              </div>
              {selectedEvent.description && (
                <p className="muted event-detail-description">{selectedEvent.description}</p>
              )}
              {isAdmin && (
                <div className="event-detail-actions">
                  {confirmDelete ? (
                    <>
                      <p className="form-message" role="alert">
                        Delete this event and its attendance, registrations, appeals, and feedback?
                        This cannot be undone. Any Google Calendar entry must be removed separately.
                      </p>
                      <Button
                        variant="outline"
                        disabled={deleting}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Cancel
                      </Button>
                      <Button disabled={deleting} onClick={() => void deleteEvent()}>
                        {deleting ? 'Deleting…' : 'Confirm delete'}
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                      Delete event
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
async function uniqueEventCode() {
  const db = requireSupabase();
  for (let attempt = 0; attempt < 10; attempt++) {
    const bytes = new Uint8Array(5);
    crypto.getRandomValues(bytes);
    const code = Array.from(bytes, (n) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[n % 26]).join('');
    const { data, error } = await db.from('events').select('id').eq('code', code).maybeSingle();
    if (error) throw error;
    if (!data) return code;
  }
  throw new Error('Could not create a unique check-in code. Please retry.');
}
type ReviewAppeal = Appeal & { event_title?: string; member_name?: string };
function ReviewsView({
  userId,
  isLeader,
  onNotice,
}: {
  userId: string;
  isLeader: boolean;
  onNotice: (s: string) => void;
}) {
  const [appeals, setAppeals] = useState<ReviewAppeal[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setLoading(true);
    const db = requireSupabase();
    const [a, e] = await Promise.all([
      db
        .from('point_appeal')
        .select('id,event_id,user_id,appeal_reason,picture_url,status,admin_response,created_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      isLeader
        ? db
            .from('events')
            .select(
              'id,title,start_time,end_time,location,point_value,point_type,status,description,is_registerable,available_to_pledges,is_non_event',
            )
            .eq('status', 'pending')
            .order('start_time', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (a.error) onNotice(a.error.message);
    if (e.error) onNotice(e.error.message);
    const appealRows = (a.data || []) as Appeal[];
    const eventIds = [...new Set(appealRows.map((row) => row.event_id))];
    const memberIds = [...new Set(appealRows.map((row) => row.user_id))];
    const [appealEvents, appealMembers] = await Promise.all([
      eventIds.length
        ? db.from('events').select('id,title').in('id', eventIds)
        : Promise.resolve({ data: [] }),
      memberIds.length
        ? db.from('users').select('user_id,first_name,last_name').in('user_id', memberIds)
        : Promise.resolve({ data: [] }),
    ]);
    const eventNames = new Map((appealEvents.data || []).map((row) => [row.id, row.title]));
    const memberNames = new Map(
      (appealMembers.data || []).map((row) => [
        row.user_id,
        `${row.first_name || ''} ${row.last_name || ''}`.trim(),
      ]),
    );
    setAppeals(
      appealRows.map((row) => ({
        ...row,
        event_title: eventNames.get(row.event_id) || 'Event',
        member_name: memberNames.get(row.user_id) || 'Member',
      })),
    );
    setEvents((e.data || []) as Event[]);
    setLoading(false);
  }, [isLeader, onNotice]);
  useEffect(() => {
    void load();
  }, [load]);
  async function decideAppeal(appeal: Appeal, status: 'approved' | 'denied') {
    setBusy(appeal.id);
    try {
      const db = requireSupabase();
      const { error } = await db
        .from('point_appeal')
        .update({
          status,
          admin_response: responses[appeal.id] || null,
          reviewed_by: userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', appeal.id);
      if (error) throw error;
      if (status === 'approved') {
        const result = await db
          .from('event_attendance')
          .insert({ user_id: appeal.user_id, event_id: appeal.event_id });
        if (result.error && result.error.code !== '23505')
          onNotice(`Appeal approved, but attendance could not be added: ${result.error.message}`);
        else onNotice('Appeal approved and attendance recorded.');
      } else onNotice('Appeal denied.');
      await load();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not update appeal.');
    } finally {
      setBusy('');
    }
  }
  async function decideEvent(event: Event, status: 'approved' | 'rejected') {
    setBusy(event.id);
    try {
      const code = status === 'approved' ? await uniqueEventCode() : '';
      const update =
        status === 'approved'
          ? {
              status,
              code,
              approved_at: new Date().toISOString(),
              ...(event.is_non_event ? { start_time: new Date().toISOString() } : {}),
            }
          : { status };
      const db = requireSupabase();
      const { error } = await db.from('events').update(update).eq('id', event.id);
      if (error) throw error;
      if (status === 'approved' && !event.is_non_event) {
        const calendarEvent = {
          summary: event.title,
          description: event.description || '',
          location: event.location || '',
          start: { dateTime: event.start_time, timeZone: 'America/New_York' },
          end: { dateTime: event.end_time, timeZone: 'America/New_York' },
          visibility: 'public',
          status: 'confirmed',
        };
        const published = await db.functions.invoke('google-calendar-auth', {
          body: { calendarEvent },
        });
        onNotice(
          published.error || published.data?.error
            ? `Event approved. Check-in code: ${code}. Calendar publication needs attention.`
            : `Event approved. Check-in code: ${code}. Calendar event published.`,
        );
      } else
        onNotice(
          status === 'approved' ? `Event approved. Check-in code: ${code}.` : 'Event rejected.',
        );
      await load();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not review event.');
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="content-stack">
      <div className="stats-grid">
        <Metric
          label="POINT APPEALS"
          value={String(appeals.length)}
          detail="Awaiting a decision"
          icon={Trophy}
        />
        {isLeader && (
          <Metric
            label="EVENT REQUESTS"
            value={String(events.length)}
            detail="Awaiting approval"
            icon={CalendarDays}
          />
        )}
      </div>
      <Card>
        <CardContent className="panel-content">
          <SectionTitle kicker="REVIEW QUEUE" title="Point appeals" />
          {loading ? (
            <p>Loading reviews…</p>
          ) : appeals.length ? (
            appeals.map((appeal) => (
              <div className="review-row" key={appeal.id}>
                <div>
                  <p className="eyebrow">SUBMITTED {formatDate(appeal.created_at)}</p>
                  <h3>
                    {appeal.event_title} · {appeal.member_name}
                  </h3>
                  <p>{appeal.appeal_reason}</p>
                  {appeal.picture_url && (
                    <a
                      href={appeal.picture_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-link"
                    >
                      View evidence
                    </a>
                  )}
                </div>
                <div className="review-actions">
                  <Input
                    aria-label="Response to member"
                    placeholder="Response to member (optional)"
                    value={responses[appeal.id] || ''}
                    onChange={(e) => setResponses({ ...responses, [appeal.id]: e.target.value })}
                  />
                  <div>
                    <Button
                      variant="outline"
                      disabled={busy === appeal.id}
                      onClick={() => void decideAppeal(appeal, 'denied')}
                    >
                      Deny
                    </Button>
                    <Button
                      disabled={busy === appeal.id}
                      onClick={() => void decideAppeal(appeal, 'approved')}
                    >
                      Approve
                    </Button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="empty-state">
              <Check size={26} />
              <h3>All caught up</h3>
              <p>No point appeals are waiting for review.</p>
            </div>
          )}
        </CardContent>
      </Card>
      {isLeader && (
        <Card>
          <CardContent className="panel-content">
            <SectionTitle kicker="REVIEW QUEUE" title="Event requests" />
            {events.length ? (
              events.map((event) => (
                <div className="review-row" key={event.id}>
                  <div>
                    <p className="eyebrow">{formatDate(event.start_time)}</p>
                    <h3>{event.title}</h3>
                    <p>
                      {event.description || 'No description'} · {event.location}
                    </p>
                  </div>
                  <div className="review-actions">
                    <div>
                      <Button
                        variant="outline"
                        disabled={busy === event.id}
                        onClick={() => void decideEvent(event, 'rejected')}
                      >
                        Reject
                      </Button>
                      <Button
                        disabled={busy === event.id}
                        onClick={() => void decideEvent(event, 'approved')}
                      >
                        Approve
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Check size={26} />
                <h3>All caught up</h3>
                <p>No events are waiting for approval.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
function MembersView() {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'active' | 'abroad' | 'alumni' | 'all'>('active');
  const [members, setMembers] = useState<Profile[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const all: Profile[] = [];
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await requireSupabase()
            .from('users')
            .select(
              'user_id,first_name,last_name,email,role,officer_position,approved,pledge_class',
            )
            .order('last_name', { ascending: true })
            .range(offset, offset + 999);
          if (error) throw error;
          all.push(...((data || []) as Profile[]));
          if ((data || []).length < 1000) break;
        }
        if (active) setMembers(all);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load members.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  const groups = {
    active: members.filter(
      (member) =>
        member.approved &&
        ['brother', 'officer', 'president', 'pledge'].includes(member.role || ''),
    ),
    abroad: members.filter((member) => member.role === 'abroad'),
    alumni: members.filter((member) => member.role === 'alumni'),
    all: members,
  };
  const visible = groups[tab].filter((member) =>
    `${member.first_name || ''} ${member.last_name || ''} ${member.email || ''}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <Card>
      <CardContent className="panel-content">
        <div className="member-tabs" role="tablist" aria-label="Member status">
          {(['active', 'abroad', 'alumni', 'all'] as const).map((group) => (
            <button
              key={group}
              type="button"
              role="tab"
              aria-selected={tab === group}
              className={tab === group ? 'active' : ''}
              onClick={() => setTab(group)}
            >
              {titleCase(group)} <span>{groups[group].length}</span>
            </button>
          ))}
        </div>
        <div className="search-box member-search">
          <Search size={18} />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or email"
            aria-label="Search members"
          />
        </div>
        {error && (
          <p className="form-message" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <p className="muted">Loading members…</p>
        ) : (
          <div className="member-list" role="tabpanel">
            {visible.length ? (
              visible.map((member) => (
                <div className="member-row" key={member.user_id}>
                  <span className="avatar">{(member.first_name || 'M')[0]}</span>
                  <div>
                    <strong>
                      {member.first_name} {member.last_name}
                    </strong>
                    <p>
                      {member.email}
                      {member.pledge_class ? ` · ${member.pledge_class}` : ''}
                    </p>
                  </div>
                  <Badge>{titleCase(member.officer_position || member.role || 'Member')}</Badge>
                </div>
              ))
            ) : (
              <p className="muted">No members found in this tab.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
function InsightsView() {
  const [members, setMembers] = useState<Profile[]>([]);
  const [eventCount, setEventCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const db = requireSupabase();
    Promise.all([
      db.from('users').select('user_id,role,approved'),
      db.from('events').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
    ])
      .then(([memberResult, eventResult]) => {
        if (!active) return;
        if (memberResult.error) setError(memberResult.error.message);
        else setMembers((memberResult.data || []) as Profile[]);
        if (eventResult.error) setError(eventResult.error.message);
        setEventCount(eventResult.count || 0);
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Could not load chapter insights.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="content-stack">
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      <div className="stats-grid">
        <Metric
          label="MEMBERS"
          value={String(members.length)}
          detail="Visible to your role"
          icon={UsersRound}
        />
        <Metric
          label="APPROVED"
          value={String(members.filter((member) => member.approved).length)}
          detail="Active member profiles"
          icon={Check}
        />
        <Metric
          label="EVENTS"
          value={String(eventCount)}
          detail="Approved events"
          icon={CalendarDays}
        />
      </div>
      <Card>
        <CardContent className="panel-content">
          <SectionTitle kicker="MEMBERSHIP MIX" title="Chapter roles" />
          {loading ? (
            <p className="muted">Loading chapter roles…</p>
          ) : (
            <RolePieChart members={members} />
          )}
        </CardContent>
      </Card>
      <MemberAnalytics />
    </div>
  );
}
