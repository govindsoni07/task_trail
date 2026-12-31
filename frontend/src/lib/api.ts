import axios from "axios";

import type { Role } from "@/auth/roles";
import { supabase } from "./supabase";

// Every request to Django carries the Supabase access token as "Authorization: Bearer <token>".
export const api = axios.create({ baseURL: `${import.meta.env.VITE_API_URL}/api` });

api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export type Me = {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  team: { id: number; name: string } | null;
  supervisor: { id: number; full_name: string } | null;
};

export const getMe = () => api.get<Me>("/me/").then((res) => res.data);
