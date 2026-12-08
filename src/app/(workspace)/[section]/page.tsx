const sections = [
  'home',
  'events',
  'contacts',
  'attendance',
  'points',
  'vote',
  'news',
  'account',
  'officer',
  'officer-events',
  'reviews',
  'members',
  'insights',
  'semester-report',
  'member-feedback',
  'member-progress',
  'operations',
  'test-bank',
  'test-bank-review',
  'marketing',
  'census',
  'pledges',
  'bid-night',
] as const;

export function generateStaticParams() {
  return sections.map((section) => ({ section }));
}

export default function SectionPage() {
  return null;
}
