import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '../index.css';
import { AuthProvider } from '../contexts/AuthContext';
import { RulesPage } from './RulesPage';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { LiveSupport } from '../components/LiveSupport';

function StandaloneRules() {
  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-white to-gray-100">
      <Header />
      <main className="flex-1">
        <RulesPage />
      </main>
      <Footer />
      <LiveSupport />
    </div>
  );
}

const container = document.getElementById('root');

if (container) {
  createRoot(container).render(
    <StrictMode>
      <BrowserRouter
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true
        }}
      >
        <AuthProvider>
          <StandaloneRules />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>
  );
}
