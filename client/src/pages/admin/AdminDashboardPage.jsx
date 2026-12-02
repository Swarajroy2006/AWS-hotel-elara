import StatusBanner from '../../components/common/StatusBanner.jsx';

const PLANNED_MODULES = [
  {
    title: 'Room & Suite Inventory',
    phase: 'Phase 2',
    description: 'Create, update, and archive room listings backed by Amazon DynamoDB and S3 media.',
  },
  {
    title: 'Guest & Staff Access',
    phase: 'Phase 2',
    description: 'Role-protected staff sign-in and guest directory via Amazon Cognito.',
  },
  {
    title: 'Reservation Operations',
    phase: 'Phase 3',
    description: 'Real-time stay calendar, occupancy rules, and booking conflict prevention.',
  },
];

/**
 * Structural placeholder content inside AdminLayout for Phase 2 handoff.
 * Intentionally avoids fake analytics or simulated CRUD data.
 */
function AdminDashboardPage() {
  return (
    <div className="space-y-8 max-w-5xl">
      <StatusBanner title="Admin Layout Foundation (Phase 1)">
        This shell provides the responsive sidebar, top navigation bar, and content region for
        Phase 2. Live metrics, room management, S3 uploads, and Cognito guardrails are not yet
        connected.
      </StatusBanner>

      <div className="grid gap-6 md:grid-cols-3">
        {PLANNED_MODULES.map((mod) => (
          <section
            key={mod.title}
            className="rounded-sm border elara-hairline bg-white p-6 space-y-3"
          >
            <span className="inline-block font-ui text-[10px] uppercase tracking-[0.18em] text-elara-gold">
              {mod.phase} Scope
            </span>
            <h2 className="font-display text-2xl text-elara-dark">{mod.title}</h2>
            <p className="text-sm leading-relaxed text-elara-muted">{mod.description}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export default AdminDashboardPage;

