import Link from 'next/link';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';

export default function ForbiddenPage() {
  return (
    <AuthShell>
      <div className="w-full max-w-md space-y-4">
        <p className="mono-label text-amber-400">ACCESS RESTRICTED</p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-100">
          This resource is not available
        </h1>
        <p className="text-sm text-zinc-400">
          You do not have permission to view this page, or the resource is outside your scope.
        </p>
        <Link href="/">
          <Button variant="primary">Go to home</Button>
        </Link>
      </div>
    </AuthShell>
  );
}
