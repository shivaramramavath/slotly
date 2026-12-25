'use client';

import * as React from 'react';
import type { Role } from '@slotly/contracts';
import { Check, Minus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TopNav } from '@/components/ui/top-nav';
import { apiFetch } from '@/shared/api/api-client';

interface MatrixRow {
  area: string;
  subject: string;
  action: string;
  permissions: Record<Role, boolean>;
}

const ROLES: Role[] = ['SUPER_ADMIN', 'DESIGNER', 'FACULTY', 'STUDENT', 'VIEWER'];

export default function RolesMatrixPage() {
  const [rows, setRows] = React.useState<MatrixRow[]>([]);

  React.useEffect(() => {
    apiFetch<{ rows: MatrixRow[] }>('/roles/matrix')
      .then((res) => setRows(res.rows))
      .catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen pb-16">
      <TopNav role="DESIGNER" />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="MANAGE / ROLES & PERMISSIONS"
          title="Roles and permissions"
          description="Read-only capability matrix generated directly from CASL enforcement."
        />

        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="mono-label px-4 py-3">Capability</th>
                  {ROLES.map((r) => (
                    <th key={r} className="mono-label px-4 py-3 text-center">
                      {r}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((row) => (
                  <tr key={`${row.subject}:${row.action}`}>
                    <td className="px-4 py-3 text-zinc-200">{row.area}</td>
                    {ROLES.map((r) => (
                      <td key={r} className="px-4 py-3 text-center">
                        {row.permissions[r] ? (
                          <Check className="mx-auto h-4 w-4 text-emerald-400" />
                        ) : (
                          <Minus className="mx-auto h-4 w-4 text-zinc-600" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
