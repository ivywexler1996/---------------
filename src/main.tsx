import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import { BrowserRouter } from 'react-router-dom';
import { AssetsProvider } from './contexts/AssetsContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <AssetsProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </AssetsProvider>
    </BrowserRouter>
  </StrictMode>
);
