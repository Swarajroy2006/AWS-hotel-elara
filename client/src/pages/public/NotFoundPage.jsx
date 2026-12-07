import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';

function NotFoundPage() {
  return (
    <div className="elara-container pt-36 pb-24 max-w-xl">
      <div className="rounded-2xl border elara-hairline bg-white p-8 text-center shadow-card sm:p-12">
        <p className="elara-eyebrow">404</p>
        <h1 className="mt-2 font-display text-4xl text-elara-dark sm:text-5xl">
          Page not found
        </h1>
        <p className="mt-4 text-base text-elara-muted">
          The page you are looking for has moved or does not exist.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button to={ROUTES.HOME} variant="primary" size="md">
            Return home
          </Button>
          <Button to={ROUTES.ROOMS} variant="outline" size="md">
            Explore rooms
          </Button>
        </div>
      </div>
    </div>
  );
}

export default NotFoundPage;
