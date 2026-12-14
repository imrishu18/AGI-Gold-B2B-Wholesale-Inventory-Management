# Step 5 — Design System and Shared Components

## Design Principles
- **B2B Light Theme**: Uses clean, high-contrast, accessible slate and blue hues.
- **Utilitarian over Decorative**: Omits glassmorphism, aggressive shadows, and gradients.
- **Accessibility First**: Focus indicators, ARIA states, semantic HTML tags, and non-color-reliant feedback.

## Token Groups (Tailwind 4 CSS Variables)
- **Backgrounds**: `--background`, `--surface`
- **Text**: `--text-primary`, `--text-secondary`, `--text-muted`
- **Borders**: `--border-default`
- **Brand & Status**: `--primary`, `--success`, `--warning`, `--danger`, `--info`

## Components Created
### Actions
- `Button`: Supports variants (primary, secondary, outline, ghost, destructive), sizes, and loading state.
- `IconButton`: Focuses on icon-only actions with strict aria-label enforcement.

### Forms
- `Field`, `Label`, `FieldHint`, `FieldError`: Composable primitives for accessible forms.
- `Input`, `PasswordInput`, `Textarea`, `Select`, `Checkbox`: Styled form controls with invalid (error) state support.

### Display
- `Card`: Container for structured content.
- `Badge`, `StatusBadge`: Inline status indicators.
- `Avatar`: Fallback-supported user representation.
- `VisuallyHidden`: For screen-reader-only text.
- `Divider`: Semantic separator.

### Feedback
- `Spinner`, `Skeleton`, `PageLoadingState`: Asynchronous loading indicators.
- `EmptyState`, `NoResultsState`: Distinguished states for empty databases vs empty filter results.
- `ErrorState`, `InlineAlert`: Feedback mechanisms for failures.

### Dialogs
- `Dialog`: Base modal with escape-to-close, focus lock, and strict backdrop prevention.
- `ConfirmDialog`: Safe confirmation layer with pending-state protection.

### Data Display
- `Table` suite: Base HTML table primitives styled for the admin dashboard.
- `Pagination`: Reusable pagination controls.

### Uploads
- `FileSelector`: Generic frontend file selector with drag-and-drop, MIME validation, size limits, and image previews (no backend uploading).

## Known Limitations
- Modals rely on native `<dialog>`, which handles focus trapping and escape-key handling organically, but may lack advanced nested-dialog z-index management from libraries like Radix.
- Form controls currently rely on standard HTML events and refs; seamless integration with `react-hook-form` will be proven in business modules.

## Testing and Verification
- **Files changed**: Created 20+ component files in `src/components`, updated `src/app/router.tsx`, `src/styles/index.css`, `src/test/setup.ts`. Added test files `components.test.tsx` and `file-selector.test.tsx`.
- **Tests and results**:
  - Wrote interaction and accessibility tests for Dialog Escape close and focus restoration.
  - Tested FileSelector MIME, size and count validation. 
  - Validated Pagination boundaries.
  - All tests passed.
- **Validation retries**:
  - Found a JSDOM timeout during `userEvent.upload` with a 2MB allocated string in coverage generation. Fixed by using an empty Blob with a mocked `size` property.
  - Found unused `React` imports breaking the strict TS build. Fixed the imports across the codebase safely.
- **Manual checks performed**:
  - Ran development server and verified components in the Preview route `/preview`.
  - Confirmed focus is trapped in dialogs and restored on close.
  - Keyboard navigation verified for file inputs, buttons, and links.
  - Visuals correctly adapt without overlapping and provide correct contrast.
  - No backend requests were made.
