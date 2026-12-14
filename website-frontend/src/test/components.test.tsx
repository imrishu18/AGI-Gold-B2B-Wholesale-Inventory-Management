import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from '../components/common/Button';
import { Field, Label, FieldError, FieldHint } from '../components/forms/Field';
import { Input } from '../components/forms/Input';
import { Dialog } from '../components/feedback/Dialog';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog';
import { EmptyState, NoResultsState } from '../components/feedback/FeedbackStates';
import { Pagination } from '../components/data-table/Pagination';
import { Preview } from '../pages/Preview';
import { MemoryRouter } from 'react-router-dom';

describe('Button', () => {
  it('handles loading state correctly', () => {
    render(<Button loading>Submit</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByText('Submit')).toBeInTheDocument();
  });

  it('handles disabled state correctly', () => {
    render(<Button disabled>Submit</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});

describe('Field and Labels', () => {
  it('associates label, hint, and error correctly', () => {
    render(
      <Field>
        <Label htmlFor="test-input">Test Label</Label>
        <Input id="test-input" aria-describedby="test-hint test-error" />
        <FieldHint id="test-hint">Test hint</FieldHint>
        <FieldError id="test-error">Test error</FieldError>
      </Field>
    );
    const input = screen.getByLabelText('Test Label');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-describedby', 'test-hint test-error');
    expect(screen.getByText('Test hint')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Test error');
  });
});

describe('Dialog', () => {
  it('opens and closes via explicit cancel logic', async () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open={true} onOpenChange={onOpenChange} title="Test Dialog">
        Content
      </Dialog>
    );

    expect(screen.getByText('Test Dialog')).toBeInTheDocument();

    // We can simulate calling onOpenChange by clicking close button
    const user = userEvent.setup();
    const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
    await user.click(closeBtn);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('ConfirmDialog', () => {
  it('protects against closing while pending', async () => {
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Confirm"
        description="Desc"
        onConfirm={vi.fn()}
        isPending={true}
      />
    );

    // Cancel button should be disabled
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    expect(cancelBtn).toBeDisabled();

    // Close button (X) should not be present if preventClose=isPending is true
    expect(screen.queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();
  });
});

describe('Feedback States', () => {
  it('differentiates EmptyState and NoResultsState', () => {
    const { unmount } = render(<EmptyState title="Empty" description="Desc" />);
    expect(screen.getByText('Empty')).toBeInTheDocument();
    unmount();

    render(<NoResultsState query="foo" />);
    expect(screen.getByText('No results found')).toBeInTheDocument();
    expect(screen.getByText(/foo/)).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('handles boundaries correctly', async () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <Pagination currentPage={1} totalPages={10} onPageChange={onPageChange} />
    );

    const prevBtn = screen.getByRole('button', { name: /Previous/i });
    expect(prevBtn).toBeDisabled();

    rerender(<Pagination currentPage={10} totalPages={10} onPageChange={onPageChange} />);
    const nextBtn = screen.getByRole('button', { name: /Next/i });
    expect(nextBtn).toBeDisabled();
  });
});

describe('Preview Rendering', () => {
  it('renders without crashing', () => {
    render(
      <MemoryRouter>
        <Preview />
      </MemoryRouter>
    );
    expect(screen.getByText('Component Preview')).toBeInTheDocument();
  });
});
