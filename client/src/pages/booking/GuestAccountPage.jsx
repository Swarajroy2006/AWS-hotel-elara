import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';
import StatusBanner from '../../components/common/StatusBanner.jsx';

/**
 * Structural Guest Portal foundation (/account) inside GuestLayout.
 * Prepared for Phase 2 Cognito profile and Phase 3 guest booking management.
 */
function GuestAccountPage() {
  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <p className="elara-eyebrow">Guest Account Foundation</p>
        <h1 className="mt-2 font-display text-3xl text-elara-dark sm:text-4xl">
          Your Stay Sanctuary
        </h1>
      </div>

      <StatusBanner title="Guest Portal Shell (Phase 1)">
        Profile persistence and reservation history will connect to Amazon Cognito (Phase 2) and
        the DynamoDB booking engine (Phase 3).
      </StatusBanner>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-sm border elara-hairline bg-white p-6 sm:p-8 space-y-3">
          <h2 className="font-display text-2xl text-elara-dark">Profile Section</h2>
          <p className="text-sm leading-relaxed text-elara-muted">
            Dedicated region for guest contact details, dietary notes, and room preferences once authenticated.
          </p>
          <Button to={ROUTES.LOGIN} variant="outline" size="sm" className="mt-2">
            Go to Sign In UI
          </Button>
        </section>

        <section className="rounded-sm border elara-hairline bg-white p-6 sm:p-8 space-y-3">
          <h2 className="font-display text-2xl text-elara-dark">Booking Section</h2>
          <p className="text-sm leading-relaxed text-elara-muted">
            Upcoming and past stay cards, check-in codes, and concierge requests will populate here in Phase 3.
          </p>
          <Button to={ROUTES.ROOMS} variant="primary" size="sm" className="mt-2">
            Browse Suites
          </Button>
        </section>
      </div>
    </div>
  );
}

export default GuestAccountPage;

