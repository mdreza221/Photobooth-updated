const configured = import.meta.env.VITE_API_URL as string | undefined;
export const IS_DESKTOP = window.location.protocol === "ponds:";
export const desktopBooth = (window as Window & {
  pondsDesktop?: {
    printStrip: (image: string) => Promise<{ printed: boolean }>;
    showPhonePrint?: () => Promise<void>;
  };
}).pondsDesktop;
export const androidBooth = (window as Window & {
  skittoAndroid?: {
    saveSession: (photosJson: string, strip: string) => string;
    printSheet: (strip: string) => void;
  };
}).skittoAndroid;
export const API_URL = IS_DESKTOP ? "ponds://app/api" : configured || `http://${window.location.hostname}:8000/api`;

export type ApiSession = {
  id: string;
  public_id: string;
  name: string;
  phone: string;
  time: string;
  status: string;
  download_url: string;
};

function authHeaders(): HeadersInit {
  const token = sessionStorage.getItem("photobooth_admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...authHeaders(),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.detail || `API request failed (${response.status})`);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const api = {
  login: async (email: string, password: string) => {
    const result = await request<{ access_token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    sessionStorage.setItem("photobooth_admin_token", result.access_token);
    return result;
  },
  logout: () => sessionStorage.removeItem("photobooth_admin_token"),
  templates: () => request<any[]>("/templates"),
  saveTemplate: (template: any) => {
    const { id, updated, ...config } = template;
    const body = JSON.stringify({ name: template.name, status: template.status, config });
    return request<{ id: number }>(id && id < 10_000_000_000
      ? `/templates/${id}`
      : "/templates", { method: id && id < 10_000_000_000 ? "PUT" : "POST", body });
  },
  deleteTemplate: (id: number) => request<void>(`/templates/${id}`, { method: "DELETE" }),
  createSession: async (photos: string[], strip: string) => {
    if (androidBooth) {
      const id = androidBooth.saveSession(JSON.stringify(photos), strip);
      if (!id) throw new Error("Could not save photos to the Android gallery.");
      return { id, public_id: id, download_url: "" };
    }
    return request<{ id: string; public_id: string; download_url: string }>("/sessions", {
      method: "POST",
      body: JSON.stringify({ photos, strip, name: "", phone: "" }),
    });
  },
  sessions: () => request<ApiSession[]>("/sessions"),
  deleteSession: (id: string) =>
    request<void>(`/sessions/${Number(id.replace("S-", ""))}`, { method: "DELETE" }),
  downloadUrl: (path: string) => `${API_URL.replace(/\/api$/, "")}${path}`,
  settings: () => request<Record<string, any>>("/settings"),
  saveSettings: (values: Record<string, any>) =>
    request<{ saved: number }>("/settings", {
      method: "PUT",
      body: JSON.stringify({ values }),
    }),
};
