import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './hooks/useAuth.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Spinner from './components/Spinner.jsx';
import MobileBottomNav from './components/MobileBottomNav.jsx';

// Public pages
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import GoogleOnboarding from './pages/GoogleOnboarding.jsx';
import Marketplace from './pages/Marketplace.jsx';
import ListingDetail from './pages/ListingDetail.jsx';
import FarmerPublicProfile from './pages/FarmerPublicProfile.jsx';
import Requirements from './pages/Requirements.jsx';
import RequirementDetail from './pages/RequirementDetail.jsx';
import MarketPrices from './pages/MarketPrices.jsx';

// Farmer pages
import FarmerDashboard from './pages/farmer/Dashboard.jsx';
import FarmerMyListings from './pages/farmer/MyListings.jsx';
import FarmerCreateListing from './pages/farmer/CreateListing.jsx';
import FarmerEditListing from './pages/farmer/EditListing.jsx';
import FarmerInquiries from './pages/farmer/Inquiries.jsx';
import FarmerProfile from './pages/farmer/Profile.jsx';

// Buyer pages
import BuyerDashboard from './pages/buyer/Dashboard.jsx';
import BuyerRequirements from './pages/buyer/Requirements.jsx';
import NewRequirement from './pages/buyer/NewRequirement.jsx';
import BuyerInquiries from './pages/buyer/Inquiries.jsx';
import BuyerSaved from './pages/buyer/Saved.jsx';
import BuyerProfile from './pages/buyer/Profile.jsx';

// Shared
import InquiryDetail from './pages/InquiryDetail.jsx';

// Admin pages
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import AdminListings from './pages/admin/Listings.jsx';
import AdminReports from './pages/admin/Reports.jsx';

const FarmLinkAssistantWidget = lazy(() => import('./components/FarmLinkAssistantWidget.jsx'));

export default function App() {
  const { loading, user } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Spinner /></div>;

  return (
    <>
      <Routes>
        {/* Public routes wrapped in main layout */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/marketplace/:id" element={<ListingDetail />} />
          <Route path="/farmers/:id" element={<FarmerPublicProfile />} />
          <Route path="/requirements" element={<Requirements />} />
          <Route path="/requirements/:id" element={<RequirementDetail />} />
          <Route path="/market-prices" element={<MarketPrices />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/auth/google/onboarding" element={<GoogleOnboarding />} />
        </Route>

        {/* Farmer dashboard */}
        <Route element={<ProtectedRoute roles={['FARMER']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/farmer/dashboard" element={<FarmerDashboard />} />
            <Route path="/farmer/listings" element={<FarmerMyListings />} />
            <Route path="/farmer/listings/new" element={<FarmerCreateListing />} />
            <Route path="/farmer/listings/:id/edit" element={<FarmerEditListing />} />
            <Route path="/farmer/inquiries" element={<FarmerInquiries />} />
            <Route path="/farmer/profile" element={<FarmerProfile />} />
          </Route>
        </Route>

        {/* Buyer dashboard */}
        <Route element={<ProtectedRoute roles={['BUYER']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/buyer/dashboard" element={<BuyerDashboard />} />
            <Route path="/buyer/requirements" element={<BuyerRequirements />} />
            <Route path="/buyer/inquiries" element={<BuyerInquiries />} />
            <Route path="/buyer/saved" element={<BuyerSaved />} />
            <Route path="/buyer/profile" element={<BuyerProfile />} />
          </Route>
        </Route>

        {/* Shared - inquiry detail (farmer or buyer) */}
        <Route element={<ProtectedRoute roles={['FARMER', 'BUYER']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/inquiries/:id" element={<InquiryDetail />} />
            <Route path="/requirements/new" element={<NewRequirement />} />
          </Route>
        </Route>

        {/* Admin dashboard */}
        <Route element={<ProtectedRoute roles={['ADMIN']} />}>
          <Route element={<DashboardLayout />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/listings" element={<AdminListings />} />
            <Route path="/admin/reports" element={<AdminReports />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <MobileBottomNav />
      {user && !['/login', '/register', '/auth/google/onboarding'].includes(location.pathname) && (
        <Suspense fallback={null}>
          <FarmLinkAssistantWidget />
        </Suspense>
      )}
    </>
  );
}
