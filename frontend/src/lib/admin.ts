import { ROLES, type Role } from "@/auth/roles";
import { api } from "./api";
import type { Page, Person, UserRow } from "./tasks";

export type Team = { id: number; name: string; manager: Person | null; people: number; tasks: number };
export type PersonChanges = Partial<{
  full_name: string;
  role: Role;
  team: number | null;
  supervisor: number | null;
  is_active: boolean;
}>;
export type Activity = { id: number; actor: Person | null; text: string; created_at: string };

export type PeopleFilter = { search: string; role: string; team: string; status: string };

/** Search matches a name or email. "off" people can't log in. */
export function filterPeople(people: UserRow[], { search, role, team, status }: PeopleFilter): UserRow[] {
  const words = search.trim().toLowerCase();
  return people.filter(
    (p) =>
      (!words || `${p.full_name} ${p.email}`.toLowerCase().includes(words)) &&
      (!role || p.role === role) &&
      (!team || String(p.team?.id) === team) &&
      (!status || p.is_active === (status === "on")),
  );
}

/** Supervisors that a worker of this team can have. */
export const supervisorsOf = (people: UserRow[], team: number | null) =>
  people.filter((p) => p.role === "supervisor" && p.is_active && p.team?.id === team);

/** "Admin", "Manager" and so on, for menus. */
export const ROLE_OPTIONS = ROLES.map((role) => ({ value: role, label: role[0].toUpperCase() + role.slice(1) }));

export const listPeople = () => api.get<UserRow[]>("/users/").then((r) => r.data);
export const updatePerson = (id: number, changes: PersonChanges) =>
  api.patch<UserRow>(`/users/${id}/`, changes).then((r) => r.data);
export const removePerson = (id: number) => api.delete(`/users/${id}/`);
export const setPassword = (id: number, password: string) => api.post(`/users/${id}/password/`, { password });

export const listTeams = () => api.get<Team[]>("/teams/").then((r) => r.data);
export const createTeam = (name: string) => api.post<Team>("/teams/", { name }).then((r) => r.data);
export const updateTeam = (id: number, changes: { name?: string; manager?: number }) =>
  api.patch<Team>(`/teams/${id}/`, changes).then((r) => r.data);
export const deleteTeam = (id: number) => api.delete(`/teams/${id}/`);

export const listActivity = (page: number) =>
  api.get<Page<Activity>>("/activity/", { params: { page } }).then((r) => r.data);
