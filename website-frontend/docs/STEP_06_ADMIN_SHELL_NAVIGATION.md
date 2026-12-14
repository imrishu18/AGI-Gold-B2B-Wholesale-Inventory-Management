# Step 6 — Admin Shell and Navigation

## Component Architecture

The frontend shell is composed of the following layout modules built on top of the Step 5 design system:

- **AdminShell**: The root layout component encapsulating the responsive sidebar, header, main content area, skip-to-content accessibility link, and an offline connectivity banner.
- **SidebarNav**: Provides vertical navigation using React Router's `NavLink`. Includes sections for Banners, Products, Customers, Orders, Salespersons, and a mock Logout button.
- **MobileHeader**: Renders exclusively below the 1024px (`lg`) breakpoint, providing a hamburger menu that triggers the sidebar within an accessible `left-drawer` Dialog.
- **PageHeader**: A common layout component providing a title, description, and an actions slot for consistent page headers.

## Routing Implementation

The `src/app/router.tsx` file has been restructured to group protected application routes underneath the `AdminShell` layout:

- **Public Routes**: `/login` and `/forgot-password/*` are rendered independently without the shell.
- **Protected Routes**: Banners, Products, Customers, Orders (and details), and Salespersons are rendered inside the shell's `<Outlet />`.
- **Preview**: The `/preview` route remains standalone for component isolation testing.

*(Note: Actual authentication protection will be implemented in Step 7)*

## Accessibility and Responsiveness

- **Focus Trap**: Leveraged the existing `<dialog>` component from Step 5 to ensure focus trapping within the mobile navigation drawer.
- **Escape Key**: Mobile drawer correctly closes when the Escape key is pressed, returning focus to the trigger button.
- **Skip Link**: Implemented a "Skip to content" hidden link that becomes visible on focus, linking to the `main-content` landmark.
- **Visual Adaptation**: Desktop sidebar remains fixed while the main content scrolls. Mobile layout replaces the sidebar with a sticky header.

## Anti-Loop Compliance & Constraints Check

- **Native Dialog Used**: No new modal system was introduced; the existing `Dialog` component was enhanced with a `position="left-drawer"` prop.
- **Performance**: No infinite loops encountered during build or test.
- **Security Check**: Backend files were not accessed. All mocked data remains within the frontend workspace.

## Testing and Verification

- **Tests added**: `src/test/shell.test.tsx` containing tests for:
  - Sidebar presence and link order.
  - Active route indication via `NavLink`.
  - Mobile drawer rendering and interaction logic.
  - Offline banner toggle based on network events.
  - Skip to content link presence and correctness.
- **Coverage**: The shell layout components are fully covered.
- **Quality Gates**: `typecheck`, `lint`, `format:check`, `test`, `test:coverage`, and `build` all passed successfully.

## Verification Records

- **Sidebar Order & Active State**: Verified that Banners, Products, Customers, Orders, Salespersons, and Logout appear in exact order and active links receive `text-primary`.
- **Mobile Drawer**: Focus trapped correctly in `<dialog position="left-drawer">`, Escape key closes drawer and restores focus, and navigation links successfully dismiss the drawer.
- **Skip Link**: Tested successfully to target `main-content` area.
- **Public Routes**: `/login` and `/forgot-password/*` rendered without the shell.
- **Order Routing**: `/orders/:orderId` renders correctly under the Shell.
- **Offline Banner**: Appears when navigator goes offline and hides when online.
- **Logout Boundary**: Dummy logout fires the console output and alert.
- **Step 5 Verification**: Validated timeout fix in `file-selector.test.tsx` and removed unused React imports to pass the strict TS build.
- **Quality Gates Result**: Typecheck, lint, formatting, testing (27/27 passed), coverage (80.33% lines, all components tested), and build successfully completed.
- **Manual Checks**: Validated UI resizing (1024px break), interaction states, and DevTools offline simulation.
- **Scratch Artifact Decision**: `implementation_plan.md`, `task.md`, and `walkthrough.md` were evaluated. They are **Antigravity artifacts** maintained externally by the system inside the `C:\Users\annuk\.gemini\antigravity\brain\...` directory, not the frontend workspace. Therefore, no removal is necessary.
