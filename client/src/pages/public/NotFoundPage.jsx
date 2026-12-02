import { ROUTES } from '../../constants/routes.js';
import Button from '../../components/common/Button.jsx';

function NotFoundPage() {
  return (
    <div className="elara-container pt-36 pb-24 text-center max-w-xl">
      <p className="elara-eyebrow">404</p>
      <h1 className="mt-3 font-display text-4xl text-elara-dark sm:text-5xl">
        Page Not Found
      </h1>
      <p className="mt-4 text-base text-elara-muted">
        The sanctuary page you are looking for has moved or does not exist.
      </p>
      <div className="mt-8 flex justify-center gap-4">
        <Button to={ROUTES.HOME} variant="primary" size="md">
          Return Home
        </Button>
        <Button to={ROUTES.ROOMS} variant="outline" size="md">
          Explore Rooms
        </Button>
      </div>
    </div>
  );
}

export default NotFoundPage;

