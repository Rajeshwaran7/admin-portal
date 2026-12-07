import { Link } from 'react-router-dom';
import { Button } from '@/shared/components/ui/button';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('404 Not Found');

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-6 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The requested route does not exist or has been moved.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Back to Dashboard</Link>
      </Button>
    </div>
  );
}
