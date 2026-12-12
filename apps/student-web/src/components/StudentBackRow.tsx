import type { ReactNode } from 'react';

export function StudentBackRow({ children }: { children: ReactNode }) {
  return (
    <div className="student-back-row">
      {children}
      <span aria-hidden="true" className="student-back-decoration" />
    </div>
  );
}
