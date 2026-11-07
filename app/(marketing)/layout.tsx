import type { ReactNode } from 'react';
// The Phase 0 landing stylesheet, unchanged. Every rule is scoped under .lp except body{margin:0}.
import '@/styles/landing.css';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return children;
}
