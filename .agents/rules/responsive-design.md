# Responsive Design & Localization Rules

1. **Target Viewports**: Every page and portal layout must work cleanly without accidental horizontal scrolling at:
   - `360px` (compact mobile)
   - `390px` (standard mobile)
   - `768px` (tablet)
   - `1024px` (laptop)
   - `1366px` (desktop)
2. **Mobile-First & Low-End Optimization**:
   - Minimum `44px × 44px` (`min-h-11 min-w-11`) touch targets on mobile interactive controls.
   - Avoid heavy animations or oversized bundles on student/exam/public routes.
   - Render data tables as responsive stacked cards on mobile or inside bounded `overflow-x-auto` containers so the document body never overflows horizontally.
3. **Portal Shell Separation**:
   - **Student & Parent**: Mobile bottom navigation bar + compact header; full-screen distraction-free mode for `/exam/[attemptId]`.
   - **Admin, Teacher & Super Admin**: Mobile slide-over drawer + persistent responsive sidebar on desktop.
4. **Multilingual Support (`next-intl`)**:
   - Support English (`en`), Hindi (`hi`), and Marathi (`mr`).
   - Never hardcode user-facing UI strings inside components when a translation key belongs in `messages/{en,hi,mr}.json`.
