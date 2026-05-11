import { createContext, useContext, useReducer, useCallback, useMemo } from 'react';

const ToastContext = createContext(null);

let toastId = 0;

function toastReducer(state, action) {
  switch (action.type) {
    case 'ADD':
      return [...state, action.toast].slice(-5); // Max 5 toasts
    case 'REMOVE':
      return state.filter(t => t.id !== action.id);
    default:
      return state;
  }
}

export function ToastProvider({ children }) {
  const [toasts, dispatch] = useReducer(toastReducer, []);

  const showToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = ++toastId;
    dispatch({ type: 'ADD', toast: { id, message, type, duration } });

    // Auto-dismiss
    setTimeout(() => {
      dispatch({ type: 'REMOVE', id });
    }, duration);

    return id;
  }, []);

  const dismissToast = useCallback((id) => {
    dispatch({ type: 'REMOVE', id });
  }, []);

  // Convenience methods
  const toast = useMemo(() => ({
    success: (msg, dur) => showToast(msg, 'success', dur),
    error: (msg, dur) => showToast(msg, 'error', dur || 6000),
    warning: (msg, dur) => showToast(msg, 'warning', dur),
    info: (msg, dur) => showToast(msg, 'info', dur),
  }), [showToast]);

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast, toast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}

export default ToastContext;
