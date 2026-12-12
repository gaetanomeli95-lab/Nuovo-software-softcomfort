import { Hammer } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';

export function InPreparazione({ titolo, descrizione }: { titolo: string; descrizione: string }) {
  return (
    <div className="space-y-4">
      <PageHeader title={titolo} description={descrizione} />
      <Card>
        <EmptyState
          icon={Hammer}
          title="In preparazione"
          description="Questa pagina è in costruzione. Il database e le regole di accesso sono già pronti."
        />
      </Card>
    </div>
  );
}
