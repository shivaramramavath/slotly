import NewProjectPage from '@/app/(designer)/projects/new/page';
import { RouteModal } from '@/shared/ui/RouteModal';

export default function NewProjectModal() {
  return (
    <RouteModal title="New timetable project">
      <NewProjectPage />
    </RouteModal>
  );
}
