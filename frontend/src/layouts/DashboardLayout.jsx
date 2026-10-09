import { NavLink, Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useAuth } from '../hooks/useAuth.jsx';

const itemCls = ({ isActive }) =>
  `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
    isActive ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-brand-50 hover:text-brand-700'
  }`;

function FarmerNav() {
  return (
    <>
      <NavLink to="/farmer/dashboard" end className={itemCls}>Overview</NavLink>
      <NavLink to="/farmer/listings" className={itemCls}>My Listings</NavLink>
      <NavLink to="/farmer/listings/new" className={itemCls}>List a Crop</NavLink>
      <NavLink to="/farmer/inquiries" className={itemCls}>Buyer Inquiries</NavLink>
      <NavLink to="/requirements" className={itemCls}>Buyer Requirements</NavLink>
      <NavLink to="/farmer/profile" className={itemCls}>My Profile</NavLink>
    </>
  );
}

function BuyerNav() {
  return (
    <>
      <NavLink to="/buyer/dashboard" end className={itemCls}>Overview</NavLink>
      <NavLink to="/marketplace" className={itemCls}>Find Crops</NavLink>
      <NavLink to="/buyer/requirements" className={itemCls}>My Requirements</NavLink>
      <NavLink to="/requirements/new" className={itemCls}>Post Requirement</NavLink>
      <NavLink to="/buyer/inquiries" className={itemCls}>My Inquiries</NavLink>
      <NavLink to="/buyer/saved" className={itemCls}>Saved Crops</NavLink>
      <NavLink to="/buyer/profile" className={itemCls}>My Profile</NavLink>
    </>
  );
}

function AdminNav() {
  return (
    <>
      <NavLink to="/admin/dashboard" end className={itemCls}>Overview</NavLink>
      <NavLink to="/admin/users" className={itemCls}>Users &amp; Verification</NavLink>
      <NavLink to="/admin/listings" className={itemCls}>Listings</NavLink>
      <NavLink to="/admin/reports" className={itemCls}>Reports</NavLink>
    </>
  );
}

export default function DashboardLayout() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar />
      <div className="container-page w-full min-w-0 flex-1 flex flex-col md:flex-row gap-6 py-6">
        <aside className="w-full min-w-0 md:w-64 md:flex-shrink-0">
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-2 md:pb-0">
            {user?.role === 'FARMER' && <FarmerNav />}
            {user?.role === 'BUYER' && <BuyerNav />}
            {user?.role === 'ADMIN' && <AdminNav />}
          </nav>
        </aside>
        <main className="flex-1 min-w-0 pb-16 md:pb-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
