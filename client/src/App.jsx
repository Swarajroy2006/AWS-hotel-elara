import { BrowserRouter } from 'react-router-dom';
import { BookingSearchProvider } from './context/BookingSearchContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import AppRouter from './routes/AppRouter.jsx';

/**
 * Root application component wrapping router and shared booking search context.
 */
function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <BookingSearchProvider>
          <AppRouter />
        </BookingSearchProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
