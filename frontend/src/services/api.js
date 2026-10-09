import axios from 'axios';

const apiOrigin = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/i, '');
const api = axios.create({ baseURL: apiOrigin ? `${apiOrigin}/api` : '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('farmlink_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function apiErrorMessage(err) {
  return err?.response?.data?.error || 'Something went wrong. Please try again.';
}

// --- Auth ---
export const registerUser = (data) => api.post('/auth/register', data);
export const loginUser = (data) => api.post('/auth/login', data);
export const fetchMe = () => api.get('/auth/me');
export const getGoogleConfig = () => api.get('/auth/google/config');
export const googleVerify = (id_token) => api.post('/auth/google/verify', { id_token });
export const googleComplete = (onboarding_token, role) => api.post('/auth/google/complete', { onboarding_token, role });

// --- Farmer ---
export const getFarmerDashboard = () => api.get('/farmers/dashboard');
export const getFarmerProfile = () => api.get('/farmers/me');
export const updateFarmerProfile = (formData) => api.put('/farmers/me', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const getPublicFarmer = (id) => api.get(`/farmers/${id}`);
export const getFarmerMatches = () => api.get('/farmers/matches');
export const requestFarmerVerification = () => api.post('/farmers/me/request-verification');

// --- Buyer ---
export const getBuyerDashboard = () => api.get('/buyers/dashboard');
export const getBuyerProfile = () => api.get('/buyers/me');
export const updateBuyerProfile = (formData) => api.put('/buyers/me', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const getBuyerMatches = () => api.get('/buyers/matches');
export const getSavedListings = () => api.get('/buyers/saved');
export const requestBuyerVerification = () => api.post('/buyers/me/request-verification');

// --- Listings ---
export const searchListings = (params) => api.get('/listings/search', { params });
export const getMyListings = () => api.get('/listings/mine');
export const getListingDetail = (id) => api.get(`/listings/${id}`);
export const createListing = (formData) => api.post('/listings', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const updateListing = (id, formData) => api.put(`/listings/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const deleteCropImage = (listingId, imageId) => api.delete(`/listings/${listingId}/images/${imageId}`);
export const setListingStatus = (id, status) => api.patch(`/listings/${id}/status`, { status });
export const deleteListing = (id) => api.delete(`/listings/${id}`);
export const saveListing = (id) => api.post(`/listings/${id}/save`);
export const unsaveListing = (id) => api.delete(`/listings/${id}/save`);

// --- Requirements ---
export const browseRequirements = (params) => api.get('/requirements', { params });
export const getRequirement = (id) => api.get(`/requirements/${id}`);
export const getMyRequirements = () => api.get('/requirements/mine');
export const createRequirement = (data) => api.post('/requirements', data);
export const updateRequirement = (id, data) => api.put(`/requirements/${id}`, data);
export const deleteRequirement = (id) => api.delete(`/requirements/${id}`);

// --- Inquiries & Messaging ---
export const createInquiry = (data) => api.post('/inquiries', data);
export const createInquiryFromRequirement = (data) => api.post('/inquiries/from-requirement', data);
export const getFarmerInquiries = () => api.get('/inquiries/farmer');
export const getBuyerInquiries = () => api.get('/inquiries/buyer');
export const getInquiryDetail = (id) => api.get(`/inquiries/${id}`);
export const respondToInquiry = (id, data) => api.post(`/inquiries/${id}/respond`, data);
export const getChatAttachmentConfig = () => api.get('/inquiries/attachments/config');
export const sendInquiryImage = (id, image, caption) => {
  const formData = new FormData();
  formData.append('image', image);
  formData.append('caption', caption);
  return api.post(`/inquiries/${id}/messages`, formData);
};
export const getInquiryAttachment = (id, filename) => api.get(
  `/inquiries/${id}/attachments/${encodeURIComponent(filename)}`,
  { responseType: 'blob' },
);

// --- Offers & Structured Negotiation ---
export const createOffer = (inquiryId, data) => api.post(`/offers/inquiry/${inquiryId}`, data);
export const getOffers = (inquiryId) => api.get(`/offers/inquiry/${inquiryId}`);
export const acceptOffer = (id) => api.post(`/offers/${id}/accept`);
export const rejectOffer = (id) => api.post(`/offers/${id}/reject`);

// --- Transactions & Lifecycle Tracking ---
export const getMyTransactions = () => api.get('/transactions');
export const getTransactionDetail = (id) => api.get(`/transactions/${id}`);
export const updateTransactionStatus = (id, data) => api.patch(`/transactions/${id}/status`, data);

// --- FarmLink Assistant & Support ---
export const getAssistantConfig = () => api.get('/assistant/config');
export const getAssistantLanguage = () => api.get('/assistant/language');
export const setAssistantLanguage = (lang) => api.put('/assistant/language', { lang });
export const sendAssistantMessage = (data) => api.post('/assistant/chat', data);
export const createSupportCase = (data) => api.post('/support/cases', data);

// --- Reviews ---
export const createReview = (data) => api.post('/reviews', data);
export const getReviewsForUser = (userId) => api.get(`/reviews/user/${userId}`);

// --- Notifications ---
export const getNotifications = () => api.get('/notifications');
export const markNotificationRead = (id) => api.patch(`/notifications/${id}/read`);
export const markAllNotificationsRead = () => api.patch('/notifications/read-all');

// --- Reports ---
export const createReport = (data) => api.post('/reports', data);

// --- Market & Translation ---
export const getMarketPrices = () => api.get('/market/prices');
export const getMarketIntelligence = (params) => api.get('/market/intelligence', { params });
export const getLanguages = () => api.get('/market/languages');
export const translateMessage = (data) => api.post('/market/translate', data);

// --- Admin ---
export const getAdminStats = () => api.get('/admin/stats');
export const getAdminUsers = (params) => api.get('/admin/users', { params });
export const verifyFarmerAdmin = (id, status) => api.patch(`/admin/farmers/${id}/verify`, { status });
export const verifyBuyerAdmin = (id, status) => api.patch(`/admin/buyers/${id}/verify`, { status });
export const suspendUserAdmin = (id, suspended) => api.patch(`/admin/users/${id}/suspend`, { suspended });
export const getAdminListings = () => api.get('/admin/listings');
export const moderateListingAdmin = (id, moderation_status) => api.patch(`/admin/listings/${id}/moderate`, { moderation_status });
export const removeListingAdmin = (id) => api.delete(`/admin/listings/${id}`);
export const getAdminReports = () => api.get('/admin/reports');
export const resolveReportAdmin = (id, status) => api.patch(`/admin/reports/${id}`, { status });

export default api;
