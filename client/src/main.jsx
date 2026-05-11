import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ToastProvider } from './context/ToastContext'
import { I18nProvider } from './i18n'
import App from './App'
import Toast from './components/Toast'
import ErrorBoundary from './components/ErrorBoundary'
import './styles/kinetic-vault.css'
import './styles/phase2.css'
import './styles/phase5.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <ToastProvider>
          <ErrorBoundary>
            <App />
            <Toast />
          </ErrorBoundary>
        </ToastProvider>
      </I18nProvider>
    </BrowserRouter>
  </React.StrictMode>
)
