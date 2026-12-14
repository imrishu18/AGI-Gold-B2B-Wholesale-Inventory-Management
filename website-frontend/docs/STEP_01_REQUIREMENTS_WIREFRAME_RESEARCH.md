# Step 1 — Requirements and Wireframe Research Report

## 1. Overall Result

- Status: PASS
- Ready for Step 2 contract mapping: YES
- Blocking reasons: None
- Sources successfully analysed: 4 (Master PRD, Admin Frontend PRD, Backend Test Plan, Wireframe)

## 2. Source Inventory

| Source | Exact path | Purpose | Read status |
|---|---|---|---|
| Master PRD | `D:\websitefrontend\hardware_wholesale_master_prd.md` | Business model, roles, workflows, rules | Read |
| Admin Frontend PRD | `D:\websitefrontend\HARDWARE_ADMIN_FRONTEND_PRD.md` | Website requirements, architecture, security, responsiveness | Read |
| Backend Final Boss Test Plan | `D:\websitefrontend\backend-final-boss-test-plan.md` | Backend info, expected behaviour, test conditions | Read |
| Wireframe | `D:\websitefrontend\Screenshot (298).png` | Screen layout, navigation, tables, user actions | Read |

## 3. Confirmed Product Understanding

- **Business model**: A single-seller B2B hardware wholesale ordering platform.
- **User roles**: Admin (business owner), Customer (retail shop owner), Salesperson (business rep).
- **Website users**: Admin is the sole user of the admin website. Customers and Salespersons use the mobile app.
- **Payment and delivery model**: Payment is offline/manual. Delivery is offline/manual.
- **Primary workflows**:
  - Admin lists products, banners, and categories.
  - Customers and approved salespersons (on behalf of customers) place orders.
  - Order starts as `pending`.
  - Admin confirms order (stock reduced only at this point).
  - Admin manually updates status and uploads externally generated invoices.
- **Non-negotiable rules**: Admin is the only seller. This is not a marketplace. No online payment gateways or delivery partner integration for MVP.

## 4. Source Precedence Used

Conflicts and clarifications were processed using the requested precedence hierarchy:
1. Explicit business rules in the Master PRD.
2. Security and correctness requirements in the Admin Frontend PRD.
3. Backend information documented in the Backend Final Boss Test Plan.
4. Wireframe information architecture and screen intent.
5. Optional visual assumptions.

No assumptions were used to override documented business logic or security requirements. Unverified backend behaviors have been marked for Step 2.

## 5. Admin Website Scope

| Module | Admin capabilities | Important rules | Source evidence |
|---|---|---|---|
| Authentication | Login, Email OTP Forgot Password, Logout. | Only admin role allowed. Rate-limiting and session management required. | Frontend PRD / Master PRD |
| Banner | View, Add, Replace, Delete banners. | Min 1, Max 3 banners. | Master PRD / Wireframe |
| Category | Add, Edit, Delete categories. | Managed inside the Product section. Soft-delete constraints apply. | Master PRD / Frontend PRD |
| Product | View, Add, Edit, Soft-delete products. | 1 to 4 images. Quantity >= 0. Low stock marked at < 20. Direct/Discount pricing modes. | Master PRD / Frontend PRD |
| Customer | View list, Search, Detail view, Edit Category. | Categories A, B, and C dictate pricing. Only safe fields exposed. | Master PRD / Frontend PRD |
| Orders | View list, Confirm/Update status, Edit quantity, Upload Invoice. | Quantity edit only while `pending`. Stock reduced only on confirm. | Master PRD / Frontend PRD |
| Salespersons | View list, Approve, Block, View order count & IDs. | Salesperson requires approval to place orders. | Master PRD / Frontend PRD |
| Logout | Secure session termination. | Clears local cache/state. Redirects to `/login`. | Frontend PRD |

## 6. Wireframe Analysis

### 6.1 Superadmin Login
- **Visible structure**: Center-aligned card.
- **Fields and actions**: One Login Identifier field accepting loginId, email or phone. Password. Show/hide password. Login button. Forgot Password link.
- **PRD alignment**: Wireframe requires updating to support the single identifier field, show/hide password, and forgot password link.

### 6.2 Welcome/Admin Shell
- **Visible structure**: Permanent left sidebar with navigation. Main content area on the right.
- **Fields and actions**: Sidebar items (Banner, Product, Customers, Orders, Sales Person, Log Out).
- **Written wireframe notes**: "IT WILL BE ONLY USED BY SUPERADMIN (OWNER)"
- **PRD alignment**: Recommends redirecting directly to Banner screen rather than a neutral welcome panel for operational efficiency.

### 6.3 Banner
- **Visible structure**: List of current banners and an "ADD BANNER" button.
- **Actions**: Delete, Edit (Re-upload).
- **Written wireframe notes**: "MINIMUM ONE IMAGE SHOULD ALWAYS BE THERE", "MAXIMUM 3 BANNER". Proper error handling for limits.
- **Required production refinement**: Add image previews, handle error boundaries gracefully when uploading the 4th banner or deleting the last one.

### 6.4 Product and Category
- **Visible structure**: Header actions, filters, table.
- **Fields and actions**: "add new product", "add new category". Table: Product, Description, Images, Quantity, Price, Category.
- **Written wireframe notes**: Modal for adding. Low stock notification for quantity < 20. 
- **Required production refinement**: Pagination, sorting, debounce search. "Delete" should be confirmed and marked as a soft-delete logically.

### 6.5 Customer
- **Visible structure**: Table with headers.
- **Table columns**: Name, Phone No., Email, Document, PAN/GST No., Category.
- **Fields and actions**: Dropdown to change Category (A, B, C). Filtering options.
- **Written wireframe notes**: Default category is C. Good UI pagination required.
- **Required production refinement**: Dedicated detail modal/view to prevent crowding the table. Secure document linking.

### 6.6 Orders
- **Visible structure**: Table with headers.
- **Table columns**: Name, Product, Order Id, Quantity, Order Status, Payment Status, Upload Invoice.
- **Fields and actions**: Status dropdowns, Payment dropdowns.
- **Written wireframe notes**: Invoice upload option, pagination, sorting by date.
- **Required production refinement**: 
  - **Status Conflict**: Wireframe shows pending, confirmed, shipped, delivered. Required documented API values are `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`.
  - **Payment Conflict**: Wireframe uses "cleared". Required API values are `pending`, `paid`, `partially_paid`. User-facing wording may be "Partially paid", but API value must be `partially_paid`. Do not use "cleared" as an assumed API value.
  - Dedicated detail modal for complex orders. Prevent quantity edit outside 'pending' status.

### 6.7 Salesperson
- **Visible structure**: Table with headers.
- **Table columns**: Name, Phone No., Email, No. of Orders, Order Id.
- **Fields and actions**: Clickable Order ID dropdown showing latest first.
- **Written wireframe notes**: Clicking order ID should open the order details modal.
- **Required production refinement**: Add approval/blocking toggle status which is missing from wireframe but required in PRD.

### 6.8 Logout
- **Visible structure**: Sidebar bottom button.
- **PRD alignment**: Exists as expected. Requires secure local and server session clearing.

## 7. Preliminary Screen and Route Map

| Route | Access | Screen purpose | Expected presentation |
|---|---|---|---|
| `/login` | Public | Admin login | Full page |
| `/forgot-password` | Public | Password recovery OTP | Full page |
| `/forgot-password/verify` | Public | OTP verification | Full page |
| `/forgot-password/reset` | Public | Password reset | Full page |
| `/banners` | Protected | Manage carousel banners | Main page with modals |
| `/products` | Protected | Manage products & categories | Main page with large modals/drawers |
| `/customers` | Protected | View and classify customers | Main page with detail modal |
| `/orders` | Protected | Manage order lifecycle | Main page with detail modal |
| `/orders/:orderId` | Protected | Order details | Deep-linkable or route-backed modal to survive refresh |
| `/salespersons` | Protected | Approve/manage salespersons | Main page with nested order modal |
| `/*` | Public/Protected | 404 Not Found | Standard error page |

*Note: Product, customer, and salesperson detail routes are optional only where allowed by the Frontend PRD.*

*Note: This is preliminary until Step 2 API contract verification.*

## 8. Core Business-Rule Matrix

| ID | Rule | Affected frontend module | Source | Status |
|---|---|---|---|---|
| BR-01 | Admin is the only seller | Global | Master PRD | CONFIRMED |
| BR-02 | Categories remain inside Product section | Sidebar/Product | Master PRD | CONFIRMED |
| BR-03 | Customers are categorized A, B, or C | Customer | Master PRD | CONFIRMED |
| BR-04 | Orders start as `pending`, stock not reduced | Orders | Master PRD | CONFIRMED |
| BR-05 | Stock reduces only on order `confirmed` | Orders | Master PRD | CONFIRMED |
| BR-06 | Quantity edit allowed only while `pending` | Orders | Master PRD | CONFIRMED |
| BR-07 | Payment status does not affect stock | Orders | Master PRD | CONFIRMED |
| BR-08 | Banners must be between 1 and 3 | Banners | Master PRD / Wireframe | CONFIRMED |
| BR-09 | Salespersons require approval to operate | Salesperson | Master PRD | CONFIRMED |
| BR-10 | Product deletion is soft-delete only | Product | Frontend PRD | CONFIRMED |
| BR-11 | Cancelling a confirmed order restores stock | Orders | Master PRD | CONFIRMED |
| BR-12 | Stock reduction and restoration happen exactly once | Orders | Master PRD | CONFIRMED |
| BR-13 | Duplicate confirm/cancel actions must not produce repeated stock changes | Orders | Master PRD | CONFIRMED |
| BR-14 | Frontend must prevent duplicate clicks (server remains authoritative) | Orders | Frontend PRD | CONFIRMED |

## 9. Non-Functional Requirements

- **Responsiveness**: Desktop-first (1280px+). Tablet (768-1023px) and Mobile (360-767px) fallback for emergency use. Sidebar collapses below 1024px.
- **Accessibility**: WCAG 2.2 AA compliant. Keyboard navigation, ARIA labels, focus traps in modals, adequate color contrast.
- **Security**: No raw tokens in `localStorage`. Cross-Site Request Forgery (CSRF) protection if using cookies. Safe file upload (client-side extension/size checks).
- **Reliability**: Server state is the source of truth. Prevent duplicate mutations. Graceful error handling (Toast/Boundaries).
- **Performance**: Debounce search (300-500ms). Cancel obsolete requests. Pagination for all lists.
- **File handling**: Image uploads max 2MB (banners/products), 1MB (categories). Document/Invoice uploads max 5MB. Client-side MIME validation before upload.
- **Testing**: React Testing Library, Vitest, Playwright (end-to-end), MSW (API mock).
- **Browser support**: Latest 2 stable versions of Chrome, Edge, Firefox, Safari (No IE).

## 10. Explicitly Out of Scope

- Analytics dashboard or KPI cards.
- Online payment gateway (UPI, Cashfree, Stripe, etc.).
- Invoice generation or GST calculation.
- Delivery partner integration and live tracking.
- Returns or refunds processing.
- Multi-seller marketplace features or seller registration.
- Customer or salesperson mobile portal access inside the admin website.
- Real-time WebSockets, Socket.IO, Push/SMS/WhatsApp/Email notifications.
- Staff roles or granular permissions.
- Bulk import/export.

## 11. Requirement Traceability Matrix

| Requirement area | Master PRD | Frontend PRD | Backend information | Wireframe | Final interpretation |
|---|---|---|---|---|---|
| Authentication | Defines 3 roles, Email OTP. | Restricts storage, defines login routes. | Notes Auth/Refresh/Logout/Me endpoints. | Simple login screen. | Implement secure cookie/token based login with OTP recovery. |
| Banners | Owner manages banners. | Validates 1-3 rules, file limits. | Endpoints for CRUD. | Shows 3 banner max rule. | Banner page with strict limits and graceful error handling. |
| Products/Categories | Admin manages list. | Pagination, pricing mode logic. | Details endpoints. | Shows layout & low stock rule. | Product page with Add/Edit modals, A/B/C pricing logic. |
| Customers | Manage & assign category. | Pagination, category updates. | `customers` endpoints. | Shows table and category dropdown. | Customer list with detail modal and category edit confirmation. |
| Orders | Pending start, manual updates. | Invoice upload, state updates. | Status transitions, stock logic. | Shows all statuses. | Order management with strict transition & stock logic awareness. |
| Salesperson | Approve/Block logic. | Order drill-down. | Matrix testing for states. | Shows list and order ID dropdown. | Manage approval state and view associated orders. |

## 12. Conflicts and Ambiguities

| ID | Topic | Source A | Source B or missing evidence | Impact | Step 2 action |
|---|---|---|---|---|---|
| CA-01 | Authentication Transport | Frontend PRD: HTTP-Only cookie preferred. | Backend Test Plan: Mentions Bearer tokens. | Major security architecture decision. | Authentication transport remains unresolved. No final implementation decision may be made without a confirmed contract. Access tokens and raw refresh tokens must never be stored in localStorage. |
| CA-02 | Pagination Meta Shape | Frontend PRD mentions pagination metadata. | Backend Test Plan mentions `meta` exists. | Frontend state management depends on exact structure. | Inspect response envelope for paginated endpoints in Step 2. |
| CA-03 | Multipart Field Names | Wireframe implies file uploads. | Backend Test Plan doesn't specify exact keys (e.g. `image` vs `file`). | Form submission will fail if mismatched. | Extract multipart boundary/field names in Step 2. |
| CA-04 | Duplicate Action Behavior | Frontend PRD advises against duplicate mutations. | Backend Test Plan flags idempotency checks needed. | UI feedback mechanisms. | Test repeat actions (confirm order, approve salesperson) in Step 2. |
| CA-05 | Inactive Customer State | Backend Test Plan mentions inactive customer behavior testing. | Master PRD doesn't explicitly define admin toggling customer active state. | Missing UI element if backend requires it. | Verify if customer `isActive` can be mutated by Admin in Step 2. |

## 13. Inputs Required for Step 2

Step 2 must verify the following exact contracts using supplied documents:
- **Authentication transport**: Are we using HTTP-only cookies, or Bearer tokens in headers?
- **Request fields**: Exact JSON keys for all POST/PUT bodies.
- **Response envelopes**: Is it always `{ success: true, data: {...}, message: "..." }`?
- **Pagination metadata**: Exact shape of the `meta` object (e.g., `currentPage`, `totalPages`, `totalCount`).
- **Multipart fields**: Exact keys for file uploads (banners, categories, products, invoices).
- **Query parameters**: Exact keys for search, filter, sorting, and pagination (e.g., `?search=X&page=1&limit=10`).
- **Update semantics**: Are PUT requests partial (PATCH-like) or require full object replacement?
- **Mutation response behaviour**: Do order/payment updates return the mutated object or require a subsequent GET?
- **Error statuses**: Exact mapping of 400, 401, 403, 404, 409 error shapes.
- **ID formats**: `_id` vs business IDs (e.g., `ORD-123`).

## 14. Files Created or Modified

Created:
- `D:\websitefrontend\docs\STEP_01_REQUIREMENTS_WIREFRAME_RESEARCH.md`

Modified:
- None

## 15. Backend Protection Verification

- Backend directory opened or searched: NO
- Backend files read: NO
- Backend files created: NO
- Backend files modified: NO
- Backend files deleted: NO
- Backend commands executed: NO
- Backend dependencies changed: NO
- Backend environment changed: NO
- Backend APIs called: NO
- Database accessed or modified: NO

## 16. Evidence Integrity

- Claims verified from supplied documents: All core business rules and scope limits.
- Claims inferred from wireframe: Structural layout and basic UI interactions.
- Claims remaining unverified: Exact API contracts, token transport, specific JSON structures.
- Backend behaviour claimed as verified: NO
- Requirements invented: NO

## 17. Final Recommendation

STEP 2 — FRONTEND–BACKEND CONTRACT MAPPING
