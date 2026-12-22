import * as React from 'react';

export default function DashboardLayout({
  children,
  widgets,
  sidebar,
  modal,
}: {
  children: React.ReactNode;
  widgets: React.ReactNode;
  sidebar: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <div className="relative">
      {children}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 pb-8 sm:px-6 lg:grid-cols-3">
        <div className="lg:col-span-2">{widgets}</div>
        <div>{sidebar}</div>
      </div>
      {modal}
    </div>
  );
}
