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
  'operations',
] as const;

export function generateStaticParams() {
  return sections.map((section) => ({ section }));
}

export default function SectionPage() {
  return null;
}
