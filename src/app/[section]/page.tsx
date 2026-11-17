import { Workspace } from '@/components/workspace';

const sections = [
  'home',
  'events',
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
export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <Workspace section={section} />;
}
