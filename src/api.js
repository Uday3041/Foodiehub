// ==========================================
// Shared API Client & Auth Storage Helpers
// ==========================================

const API_BASE_URL =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_API_URL) ||
  "/api";

const TOKEN_KEY = "foodiehub_token";
const USER_KEY = "foodiehub_user";

// Fallback food images when image_url in the database is empty
const CATEGORY_IMAGE_MAP = {
  pizza: "https://images.unsplash.com/photo-1649688423692-308d2fc1027d?auto=format&fit=crop&w=600&q=80",
  burgers: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
  indian: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
  desserts: "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=600&q=80",
  beverages: "https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80",
};

const DISH_IMAGE_MAP = {
  "margherita pizza": "https://images.unsplash.com/photo-1649688423692-308d2fc1027d?auto=format&fit=crop&w=600&q=80",
  "farmhouse pizza": "https://images.unsplash.com/photo-1551978129-b73f45d132eb?auto=format&fit=crop&w=600&q=80",
  "cheese burger": "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
  "veg burger": "https://images.unsplash.com/photo-1606755962773-d324e0a13086?auto=format&fit=crop&w=600&q=80",
  "paneer biryani": "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80",
  "masala dosa": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
  "cold coffee": "https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80",
};

export const FALLBACK_SVG =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">' +
      '<rect width="400" height="300" fill="#f8f8f8"/>' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" ' +
      'font-family="Arial, sans-serif" font-size="20" fill="#e23744">FoodieHub</text>' +
      "</svg>"
  );

export function resolveFoodImage(food) {
  if (food.image_url && String(food.image_url).trim() !== "") {
    return food.image_url;
  }
  const nameKey = String(food.food_name || "").trim().toLowerCase();
  if (DISH_IMAGE_MAP[nameKey]) {
    return DISH_IMAGE_MAP[nameKey];
  }
  const catKey = String(food.category_name || "").trim().toLowerCase();
  return CATEGORY_IMAGE_MAP[catKey] || FALLBACK_SVG;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function formatCurrency(amount) {
  const num = Number(amount || 0);
  return `₹${num.toFixed(2).replace(/\.00$/, "")}`;
}

export function formatDate(dateString) {
  if (!dateString) return "-";
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return String(dateString);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function apiRequest(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const rawText = await response.text();
  let data = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    const message =
      data.error ||
      (response.status >= 500 && !rawText
        ? "Cannot reach backend server on port 5000. Start it with: npm start --prefix backend"
        : `Request failed with status ${response.status}`);
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}
