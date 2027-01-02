import { api, type Me } from "./api";

export type Invite = { team: string; role: "manager" | "supervisor" | "worker"; supervisor: string | null };
export type Registration = { full_name: string; workspace: string; invite: string };
export type NewInvite = { team: number; role: Invite["role"]; supervisor: number | null };

export const register = (data: Registration) => api.post<Me>("/register/", data).then((r) => r.data);
export const getInvite = (code: string) =>
  api.get<Invite>(`/invites/${encodeURIComponent(code)}/`).then((r) => r.data);
export const createInvite = (data: NewInvite) => api.post<{ code: string }>("/invites/", data).then((r) => r.data);

export const inviteLink = (code: string) => `${window.location.origin}/register?invite=${encodeURIComponent(code)}`;
