import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { clearSessionStorage } from '../services/device';
import { useState, useEffect } from 'react';

const ProtectedRoute = () => {
  const [isValidating, setIsValidating] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const validateToken = () => {
      const token = localStorage.getItem('token');
      
      console.log('ProtectedRoute: Checking token...', !!token);
      
      if (!token) {
        console.log('ProtectedRoute: No token found');
        setIsAuthenticated(false);
        setIsValidating(false);
        return;
      }

      try {
        // Decode JWT to check if it's expired
        const payload = JSON.parse(atob(token.split('.')[1]));
        const currentTime = Date.now() / 1000;

        if (payload.exp && payload.exp < currentTime) {
          if (!navigator.onLine) {
            // Offline: allow expired token so student can still use preloaded tests.
            // Never clear localStorage — it holds the offline exam/chapter cache.
            console.warn('ProtectedRoute: Token expired but offline — allowing access.');
            setIsAuthenticated(true);
          } else {
            console.log('ProtectedRoute: Token expired');
            clearSessionStorage();
            setIsAuthenticated(false);
          }
        } else {
          console.log('ProtectedRoute: Token valid');
          setIsAuthenticated(true);
        }
      } catch (error) {
        // Invalid token format
        console.error('ProtectedRoute: Invalid token format:', error);
        if (!navigator.onLine) {
          // Don't wipe offline cache for a malformed token when offline
          setIsAuthenticated(false);
        } else {
          clearSessionStorage();
          setIsAuthenticated(false);
        }
      }
      
      setIsValidating(false);
    };

    validateToken();
  }, []);

  // Show loading while validating
  if (isValidating) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        fontSize: '18px'
      }}>
        Loading...
      </div>
    );
  }

  // Show access denied message instead of auto-redirect
  if (!isAuthenticated) {
    console.log('ProtectedRoute: Access denied - not authenticated');
    return (
      <div style={{ 
        display: 'flex', 
        flexDirection: 'column',
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        fontSize: '18px',
        textAlign: 'center'
      }}>
        <h2>Access Denied</h2>
        <p>Please login to access this page</p>
        <button 
          onClick={() => { window.location.hash = '#/login'; }}
          style={{
            padding: '10px 20px',
            backgroundColor: '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            marginTop: '10px'
          }}
        >
          Go to Login
        </button>
      </div>
    );
  }

  // A student whose validity has ended can only use the plan page, to renew.
  if (localStorage.getItem('role') === 'Student' && localStorage.getItem('premium_expired') === 'true' && pathname !== '/plan-pricing') {
    return <Navigate to="/plan-pricing" replace />;
  }

  console.log('ProtectedRoute: Rendering protected content');
  // Render protected content
  return <Outlet />;
};

export default ProtectedRoute;
