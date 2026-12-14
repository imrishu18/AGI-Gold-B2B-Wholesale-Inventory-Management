import { useState } from 'react';
import { Button } from '../components/common/Button';
import { IconButton } from '../components/common/IconButton';
import { Badge } from '../components/common/Badge';
import { StatusBadge } from '../components/common/StatusBadge';
import { Field, Label, FieldHint, FieldError } from '../components/forms/Field';
import { Input, PasswordInput } from '../components/forms/Input';
import { Checkbox } from '../components/forms/Checkbox';
import { Dialog } from '../components/feedback/Dialog';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog';
import { FileSelector } from '../components/uploads/FileSelector';
import { Pagination } from '../components/data-table/Pagination';
import {
  EmptyState,
  NoResultsState,
  ErrorState,
  InlineAlert,
  PageLoadingState,
} from '../components/feedback/FeedbackStates';
import { Search } from 'lucide-react';

export function Preview() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  return (
    <div className="p-8 space-y-12 max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold">Component Preview</h1>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">Buttons</h2>
        <div className="flex gap-4 flex-wrap">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
          <IconButton icon={<Search className="h-5 w-5" />} aria-label="Search" />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">Forms</h2>
        <div className="max-w-md space-y-4">
          <Field>
            <Label required>Email</Label>
            <Input type="email" placeholder="name@example.com" />
            <FieldHint>We'll never share your email.</FieldHint>
          </Field>
          <Field>
            <Label>Password</Label>
            <PasswordInput />
          </Field>
          <Field>
            <Label>Invalid Field</Label>
            <Input invalid />
            <FieldError>This field is required.</FieldError>
          </Field>
          <div className="flex items-center gap-2">
            <Checkbox id="terms" />
            <Label htmlFor="terms">Accept terms</Label>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">
          Badges & Alerts
        </h2>
        <div className="flex gap-4">
          <Badge>Default</Badge>
          <Badge variant="success">Success</Badge>
          <StatusBadge status="warning">Warning Status</StatusBadge>
        </div>
        <InlineAlert message="This is an inline alert." variant="info" />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">
          Feedback States
        </h2>
        <div className="grid grid-cols-2 gap-4">
          <div className="border border-border-default p-4">
            <EmptyState title="No items" description="Get started by creating one." />
          </div>
          <div className="border border-border-default p-4">
            <NoResultsState query="xyz" />
          </div>
          <div className="border border-border-default p-4">
            <ErrorState />
          </div>
          <div className="border border-border-default p-4">
            <PageLoadingState />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">Dialogs</h2>
        <div className="flex gap-4">
          <Button onClick={() => setDialogOpen(true)}>Open Dialog</Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen} title="Standard Dialog">
            <p>This is the dialog content.</p>
          </Dialog>

          <Button onClick={() => setConfirmOpen(true)}>Open Confirm</Button>
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete Item"
            description="Are you sure?"
            isDestructive
            onConfirm={() => setConfirmOpen(false)}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">Pagination</h2>
        <Pagination
          currentPage={page}
          totalPages={10}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-border-default pb-2">
          File Selection
        </h2>
        <FileSelector
          multiple
          maxSizeMB={2}
          maxFiles={3}
          accept={['.jpg', '.png']}
          onSelect={(f) => console.log(f)}
        />
      </section>
    </div>
  );
}
