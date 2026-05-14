import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import AssetDetail from './pages/AssetDetail'
import AssetForm from './pages/AssetForm'
import Users from './pages/Users'
import Requests from './pages/Requests'
import ImportWizard from './pages/ImportWizard'
import Settings from './pages/Settings'
import Profile from './pages/Profile'
import AuditLog from './pages/AuditLog'
import Reports from './pages/Reports'
import Licenses from './pages/Licenses'
import Stock from './pages/Stock'
import Items from './pages/Items'
import QRScan from './pages/QRScan'
import Login from './pages/Login'
import Documents from './pages/Documents'
import Maintenance from './pages/Maintenance'
import Budget from './pages/Budget'
import { routePermissions } from './permissions'

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <div className="loading-center"><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />
  
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        
        <Route element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/items" element={<Items />} />
          <Route path="/stock" element={<Stock />} />
          <Route path="/scan" element={<QRScan />} />
          <Route path="/assets/new" element={<AssetForm />} />
          <Route path="/assets/:id" element={<AssetDetail />} />
          <Route path="/assets/:id/edit" element={<AssetForm />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/maintenance" element={<Maintenance />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/onboarding" element={<Navigate to="/requests" replace />} />
          <Route path="/import" element={
            <ProtectedRoute roles={routePermissions['/import']}>
              <ImportWizard />
            </ProtectedRoute>
          } />
          <Route path="/users" element={
            <ProtectedRoute roles={routePermissions['/users']}>
              <Users />
            </ProtectedRoute>
          } />
          <Route path="/settings" element={
            <ProtectedRoute roles={routePermissions['/settings']}>
              <Settings />
            </ProtectedRoute>
          } />
          <Route path="/audit" element={
            <ProtectedRoute roles={routePermissions['/audit']}>
              <AuditLog />
            </ProtectedRoute>
          } />
          <Route path="/reports" element={
            <ProtectedRoute roles={routePermissions['/reports']}>
              <Reports />
            </ProtectedRoute>
          } />
          <Route path="/budget" element={
            <ProtectedRoute roles={routePermissions['/budget']}>
              <Budget />
            </ProtectedRoute>
          } />
          <Route path="/licenses" element={
            <ProtectedRoute roles={routePermissions['/licenses']}>
              <Licenses />
            </ProtectedRoute>
          } />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
