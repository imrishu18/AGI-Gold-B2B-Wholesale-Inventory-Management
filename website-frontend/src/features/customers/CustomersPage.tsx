import { PageHeader } from '../../components/layout/PageHeader';
import { CustomerManager } from './CustomerManager';

export function CustomersPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage customer profiles, verify documents, and assign discount categories."
      />
      <CustomerManager />
    </div>
  );
}
