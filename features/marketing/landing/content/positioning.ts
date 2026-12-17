import type { IconName } from '@/components/icons/Icon';

/** How the two audiences meet. Organisations are described as developing, because their tools are not built yet. */
export const CONNECTIONS: readonly { icon: IconName; title: string; text: string }[] = [
  { icon: 'users', title: 'Individuals', text: 'bring knowledge, skills, interests and ideas.' },
  { icon: 'layers', title: 'Pods', text: 'give them a shared place to agree a purpose and coordinate through tasks, check-ins and messages.' },
  { icon: 'target', title: 'Projects', text: 'turn knowledge into responsibilities and practical outcomes, with evidence a reviewer can assess.' },
  { icon: 'brief', title: 'Organisations', text: 'can support, sponsor or engage in project opportunities as our organisational offering develops.' },
  { icon: 'globe', title: 'The ecosystem', text: 'connects that experience with growth, leadership and new ventures.' },
];

/** Landing-page copy only. It is not the app's interest list (lib/onboarding.ts) and changes nothing there. */
export const DISCIPLINES: readonly string[] = [
  'Business and entrepreneurship',
  'Finance, accounting and economics',
  'Communications and public relations',
  'Marketing and growth',
  'Media, photography and creative production',
  'Writing and storytelling',
  'Research and analysis',
  'Project and operations management',
  'Human resources and organisational development',
  'Administration and coordination',
  'Community development and social impact',
  'Design and product development',
  'Technology and digital development',
  'Leadership, teamwork, negotiation and problem-solving',
];

/** Conceptual stages of development: not account roles, levels or qualifications. */
export const JOURNEY: readonly { title: string; text: string }[] = [
  { title: 'Explore', text: 'Follow your interests and discover your strengths.' },
  { title: 'Practise', text: 'Put knowledge to use and learn from feedback.' },
  { title: 'Contribute', text: 'Play your part in projects and team outcomes.' },
  { title: 'Lead and Create', text: 'Guide initiatives, develop ventures and take on greater responsibility.' },
  { title: 'Mentor and Give Back', text: 'Return to share what you learned and support others.' },
];

/** The storytelling plan. It follows validation, and the section says so. */
export const STORIES: readonly { icon: IconName; title: string; text: string }[] = [
  { icon: 'users', title: 'Member journeys', text: 'How people grew, what they tried and what they learned.' },
  { icon: 'flag', title: 'Project stories', text: 'The work, the decisions and the outcomes behind each project.' },
  { icon: 'chat', title: 'Interviews and conversations', text: 'Recorded discussions with professionals and founders, and experiences of mentorship.' },
  { icon: 'spark', title: 'Live sessions', text: 'Open conversations where members can listen, ask and take part.' },
  { icon: 'cal', title: 'In-person events', text: 'Gatherings that bring the ecosystem into the same room.' },
  { icon: 'globe', title: 'Impact and partner stories', text: 'Community impact, lessons and partnerships, shared with a wider audience.' },
];
