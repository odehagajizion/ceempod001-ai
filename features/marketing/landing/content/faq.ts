/** FAQ copy. Answers describe only what the app does today. `openByDefault` matches the legacy `open` attribute. */
export interface FaqItem { question: string; answer: string; openByDefault?: boolean }

export const FAQ_ITEMS: readonly FaqItem[] = [
  { question: 'What is Ceempod?', openByDefault: true, answer: 'Ceempod is a real world experience ecosystem where people develop capabilities, collaborate on practical projects and experience the responsibilities, communication, coordination and shared work involved in moving ideas toward outcomes.' },
  { question: 'Do I need experience to join Ceempod?', openByDefault: true, answer: 'No. Ceempod is designed to support people at different stages of development, including beginners. You choose where to begin: a learning goal, a Pod or an idea of your own.' },
  { question: 'Do I need to know how to code?', answer: 'No. Projects can require different kinds of capabilities. Research, design, communication, documentation, business development, analysis and other contributions can all be meaningful depending on the project.' },
  { question: 'What is a Pod?', answer: 'A Pod is a collaborative team working toward a shared project or venture objective. Members bring different capabilities, agree on responsibilities, coordinate tasks and contribute to shared outcomes.' },
  { question: 'How does Ceempod help me develop skills?', answer: 'Ceempod connects learning goals with practical participation. Members develop skills by working on one learning goal at a time, taking on project tasks, and saving evidence of their work for a reviewer to give feedback on.' },
  { question: 'Can I bring my own idea?', answer: "Ceempod is designed to support members who want to bring forward ideas and explore venture-building opportunities, subject to the platform's proposal and review process." },
  { question: 'Does Ceempod guarantee employment?', answer: 'No. Ceempod is intended to help members develop capabilities, practical experience and evidence of their work. It does not guarantee employment, income or venture success.' },
  { question: 'Does Ceempod use AI?', answer: "No. People make the decisions: a Pod's Founder decides who joins, and Guild members review evidence and venture proposals." },
  { question: 'What is the Guild?', answer: "The Guild is Ceempod's designated guidance and governance layer. Guild members review evidence and venture proposals, and look into safety reports, within defined permissions." },
  { question: 'What can I show on my profile?', answer: 'Your profile is intended to reflect your interests, skills, goals, learning progress, project contributions and work evidence, subject to your visibility settings.' },
  { question: 'How do I get started?', answer: 'Create your account and set up your profile. Then set a learning goal, ask to join a Pod, start your own, or propose a venture.' },
];
