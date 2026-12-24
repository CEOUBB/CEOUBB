# ui/view-skeletons Specification

### Purpose

Garantiza la fidelidad geométrica 1:1, supresión de cambios de diseño acumulados (CLS), accesibilidad WCAG 2.2 y degradación con movimiento reducido para los estados de carga de las vistas diferidas del portal CEOUBB.

### Requirements

#### Requirement: 1:1 Geometric Layout Fidelity for Dynamic View Skeletons

The system SHALL provide dedicated, layout-faithful skeleton placeholders for each dynamically imported portal view (`CalendarView`, `ResourcesView`, `AdminView`, and `ClassroomView`) matching their real spatial grid and responsive layout.

##### Scenario: Calendar view loading state

- **WHEN** the user navigates to the Calendar screen while its dynamic chunk is loading
- **THEN** the system SHALL render a geometric skeleton matching the 7-day planner frame, header controls, filter chips, and hourly grid slots

##### Scenario: Resources view loading state

- **WHEN** the user navigates to the Resources screen while its dynamic chunk is loading
- **THEN** the system SHALL render a geometric skeleton containing the lead page header, mobile application strip, category index, and resource rows in the same groups as the loaded view

##### Scenario: Admin view loading state

- **WHEN** an authorized administrator navigates to the Accounts screen while its dynamic chunk is loading
- **THEN** the system SHALL render a geometric skeleton containing the admin header metrics, search box, table rows with role labels, and pagination footer

##### Scenario: Classroom view loading state

- **WHEN** the user opens an enrolled course while the classroom module is loading
- **THEN** the system SHALL render a geometric skeleton containing the course breadcrumb, title, divider tab with the course code, 5 navigation tabs, notice post cards, and the side rail info card

#### Requirement: Accessible Loading State Announcement

The system SHALL announce loading states accessibly to assistive technologies without visual clutter.

##### Scenario: Screen reader accessibility

- **WHEN** any view skeleton is displayed in the viewport
- **THEN** its container element MUST include `role="status"`, `aria-busy="true"`, and a descriptive `aria-label` identifying the view being loaded

#### Requirement: Staggered Shimmer Motion and Reduced-Motion Degradation

The system SHALL render subtle, staggered shimmer wave animations that gracefully degrade when reduced motion is preferred.

##### Scenario: Shimmer animation sequence

- **WHEN** animated skeletons render under standard user preferences
- **THEN** elements SHALL animate with staggered `--sk-delay` values and a diagonal sweep gradient

##### Scenario: Reduced-motion user preference

- **WHEN** the user's operating system has `prefers-reduced-motion: reduce` enabled
- **THEN** the system MUST display static geometric placeholders without moving gradient sweeps

#### Requirement: Elimination of Unauthenticated Boot Waterfall Skeleton

The system SHALL eliminate the client-side boot loading skeleton for unauthenticated visitors by serving the access interface directly in the initial server-rendered document.

##### Scenario: Direct access screen presentation

- **WHEN** an unauthenticated visitor requests the root URL
- **THEN** the initial server response SHALL contain the complete institutional login UI structure and brand assets
- **AND** the viewport SHALL display the login form without flashing intermediate skeleton loaders (`LoadingScreen`)

#### Requirement: Content Faithful Skeleton Resolution

The system SHALL render every value already known at load time (static copy, course name, code, tone, teacher, account identity, stored calendar view) and SHALL draw placeholders only for data that has not arrived. Text placeholders SHALL occupy the exact line box of the text they represent, and placeholders SHALL appear only after a short delay so fast loads never flash them.

##### Scenario: Deferred view resolves

- **WHEN** a deferred portal view finishes loading after its skeleton was shown
- **THEN** the loaded view SHALL replace the skeleton in place, keeping persistent headings and controls visually stable

##### Scenario: Data placeholder resolves inside a view

- **WHEN** a list placeholder inside a loaded view (posts, announcements, conversations, sessions, periods, accounts, gradebook, interoperability resources) is replaced by its data
- **THEN** the arriving rows SHALL fade in with a capped stagger and SHALL never show an empty state while the first response is pending

#### Requirement: Input Aware Screen Changes

The system SHALL animate screen and classroom tab changes started by pointer or touch with a short entrance of the new view, SHALL keep the page responsive to input throughout, and SHALL apply changes started from the keyboard or under reduced motion immediately.

##### Scenario: Pointer navigation

- **WHEN** the user changes portal screen or classroom tab with a pointer or touch
- **THEN** the selected control SHALL show its active state at once and the incoming view SHALL settle within 150 ms of being ready
- **AND** the change SHALL NOT capture the page with a browser view transition

##### Scenario: Keyboard or reduced motion

- **WHEN** the user changes screen or tab from the keyboard, or reduced motion is preferred by the system or the account
- **THEN** the change SHALL be applied without an entrance

#### Requirement: First Tap Response

The system SHALL answer the first tap on a navigation control, including a tap made before the portal finishes hydrating, and SHALL fetch the code of the student views ahead of their first opening unless the person asked the browser to save data.

##### Scenario: Tap before hydration

- **WHEN** the user taps a navigation control or a course card while the portal is still hydrating
- **THEN** the control SHALL show that it was pressed and the view SHALL open once hydration finishes, without a second tap

##### Scenario: First opening of a view

- **WHEN** the portal has settled and the browser does not request reduced data
- **THEN** the calendar, classroom, communications and resources code SHALL be fetched one after another in the background
