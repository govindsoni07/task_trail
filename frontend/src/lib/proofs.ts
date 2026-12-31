import { api } from "./api";
import type { Stamp } from "./camera";
import type { Person } from "./tasks";

export const MAX_PHOTOS = 5; // the API's limit

/** A photo on this phone that hasn't been sent yet. `url` is only for showing it on screen. */
export type ProofPhoto = Stamp & { blob: Blob; url: string };

export const MAX_REASON = 280; // the API's limit

export type Decision = "approved" | "rejected";
export type Review = {
  id: number;
  stage: "supervisor" | "manager";
  decision: Decision;
  reason: string;
  reviewer: Person | null;
  created_at: string;
};

export type Submission = {
  id: number;
  attempt_no: number;
  status: "in_review" | "approved" | "rejected";
  remarks: string;
  submitted_at: string;
  client_uuid: string;
  submitted_by: Person | null;
  photos: {
    id: number;
    url:string | null;
    captured_at: string;
    gps_lat: number;
    gps_lng: number;
    gps_accuracy_m: number;
    device_info: string;
  }[];
  reviews: Review[]; // the supervisor's decision first, then the manager's
};

/** `clientUuid` stays the same when the same proof is sent again, so the API never saves it twice. */
export type Proof = { clientUuid: string; remarks: string; photos: ProofPhoto[] };

/** The multipart form the API expects: photos[0]image, photos[0]captured_at and so on. */
export function toProofForm({ clientUuid, remarks, photos }: Proof): FormData {
  const form = new FormData();
  form.append("client_uuid", clientUuid);
  form.append("remarks", remarks.trim());
  photos.forEach((photo, i) => {
    form.append(`photos[${i}]image`, photo.blob, `${i + 1}.jpg`);
    form.append(`photos[${i}]captured_at`, photo.capturedAt.toISOString());
    form.append(`photos[${i}]gps_lat`, String(photo.lat));
    form.append(`photos[${i}]gps_lng`, String(photo.lng));
    form.append(`photos[${i}]gps_accuracy_m`, String(photo.accuracy));
    form.append(`photos[${i}]device_info`, photo.device);
  });
  return form;
}

export const listSubmissions = (taskId: string) =>
  api.get<Submission[]>(`/tasks/${taskId}/submissions/`).then((r) => r.data);
export const submitProof = (taskId: number, proof: Proof) =>
  api.post<Submission>(`/tasks/${taskId}/submissions/`, toProofForm(proof)).then((r) => r.data);
export const reviewSubmission = (submissionId: number, decision: Decision, reason: string) =>
  api.post<Review>(`/submissions/${submissionId}/review/`, { decision, reason }).then((r) => r.data);
