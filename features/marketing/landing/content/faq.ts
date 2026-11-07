/** FAQ copy, verbatim from the Phase 0 page. `openByDefault` matches the legacy `open` attribute. */
export interface FaqItem { question: string; answer: string; openByDefault?: boolean }

export const FAQ_ITEMS: readonly FaqItem[] = [
  { question: 'What is Ceempod?', openByDefault: true, answer: 'Ceempod is a collaborative learning and venture-building ecosystem that helps people develop practical capabilities, work together on meaningful projects and build real-world experience.' },
  { question: 'Do I need experience to join Ceempod?', openByDefault: true, answer: 'No. Ceempod is designed to support people at different stages of development, including beginners. Your starting point helps shape your learning and contribution pathway.' },
  { question: 'Do I need to know how to code?', answer: 'No. Projects can require different kinds of capabilities. Research, design, communication, documentation, business development, analysis and other contributions can all be meaningful depending on the project.' },
  { question: 'What is a Pod?', answer: 'A Pod is a collaborative team working toward a shared project or venture objective. Pods are intended to bring together complementary capabilities and support coordinated work.' },
  { question: 'How does Ceempod help me develop skills?', answer: 'Ceempod connects learning goals with project requirements and practical participation. Members can develop skills through guided learning, exercises, tasks, feedback and contribution evidence.' },
  { question: 'Can I bring my own idea?', answer: "Ceempod is designed to support members who want to bring forward ideas and explore venture-building opportunities, subject to the platform's proposal and review process." },
  { question: 'Does Ceempod guarantee employment?', answer: 'No. Ceempod is intended to help members develop capabilities, practical experience and evidence of their work. It does not guarantee employment, income or venture success.' },
  { question: 'How does AI work within Ceempod?', answer: 'AI is intended to support learning, project understanding, collaboration and team recommendations. It does not replace member responsibility, human review or evidence-based assessment.' },
  { question: 'Can I collaborate with people outside my Pod?', answer: 'Ceempod is designed to support cross-Pod collaboration when teams can benefit from shared knowledge, expertise, peer feedback or joint work.' },
  { question: 'What is the Guild?', answer: "The Guild is Ceempod's designated guidance and governance layer. Guild members help support participants, review proposals, guide collaboration and strengthen ecosystem quality within defined permissions." },
  { question: 'What can I show on my profile?', answer: 'Your profile is intended to reflect your interests, skills, goals, learning progress, project contributions and work evidence, subject to your visibility settings.' },
  { question: 'How do I get started?', answer: 'Create your account, set up your profile, identify your interests and goals, and explore the available learning and collaboration pathways.' },
];
