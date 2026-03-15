import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './index.css';
import { AppRouter } from './app/AppRouter';
import { AuthProvider } from './features/auth/AuthContext';
import { applyThemeClass, getStoredThemeClass } from './config/branding';

applyThemeClass(getStoredThemeClass());

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AppRouter />
        <ToastContainer position="bottom-right" theme="dark" />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
