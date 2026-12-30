import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { AppShell } from "@/components/AppShell";
import { CameraView } from "@/components/proof/CameraView";
import { ReviewProof } from "@/components/proof/ReviewProof";
import { Notice } from "@/components/tasks/TaskBits";
import { useGps } from "@/hooks/useGps";
import type { Stamp } from "@/lib/camera";
import { describeUserAgent, getDeviceInfo } from "@/lib/device";
import { type ProofPhoto, submitProof } from "@/lib/proofs";
import { apiErrors, canWorkOn, getTask, type Task } from "@/lib/tasks";

/** Where a worker takes photos of the finished work and sends them for review. */
export default function ProofPage() {
  const { me } = useAuth();
  const { id = "" } = useParams();
  const { data: task, isPending, refetch } = useQuery({
    queryKey: ["tasks", "detail", id],
    queryFn: () => getTask(id),
  });

  if (task && task.assigned_to?.id === me?.id && canWorkOn(task.status) && task.checklist_done === task.checklist_total) {
    return <CaptureProof task={task} />;
  }
  return (
    <AppShell title="Capture proof">
      {task ? (
        <Notice>
          {canWorkOn(task.status) ? "Finish the checklist first." : "This task can't be handed in right now."}{" "}
          <Link to={`/tasks/${task.id}`} className="text-link underline underline-offset-4">
            Back to the task
          </Link>
        </Notice>
      ) : isPending ? (
        <Notice>Loading the task…</Notice>
      ) : (
        <Notice onRetry={() => refetch()}>Couldn't load the task.</Notice>
      )}
    </AppShell>
  );
}

function CaptureProof({ task }: { task: Task }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const gps = useGps(); // kept running here, so adding another photo doesn't wait for GPS again
  const device = useDeviceInfo();
  const createUrl = usePhotoUrls();

  const [photos, setPhotos] = useState<ProofPhoto[]>([]);
  const [cameraOpen, setCameraOpen] = useState(true);
  const [remarks, setRemarks] = useState("");
  const [clientUuid, setClientUuid] = useState(() => crypto.randomUUID());

  const send = useMutation({
    mutationFn: () => submitProof(task.id, { clientUuid, remarks, photos }),
    networkMode: "always", // fail right away when offline, instead of waiting silently
    onSuccess: () => {
      navigate(`/tasks/${task.id}`, { replace: true });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  /** Different photos are a different submission, so they get their own id. */
  function changePhotos(next: ProofPhoto[]) {
    setPhotos(next);
    setClientUuid(crypto.randomUUID());
    setCameraOpen(next.length === 0);
    send.reset();
  }

  function handlePhoto(blob: Blob, stamp: Stamp) {
    changePhotos([...photos, { ...stamp, blob, url: createUrl(blob) }]);
  }

  function leave() {
    if (photos.length > 0 && !window.confirm("Leave without sending? These photos will be deleted.")) return;
    navigate(`/tasks/${task.id}`, { replace: true });
  }

  if (cameraOpen) {
    return (
      <CameraView
        title={task.title}
        gps={gps}
        device={device}
        onPhoto={handlePhoto}
        onClose={() => (photos.length > 0 ? setCameraOpen(false) : leave())}
      />
    );
  }
  return (
    <ReviewProof
      photos={photos}
      remarks={remarks}
      checklistTotal={task.checklist_total}
      sending={send.isPending}
      error={send.isError ? Object.values(apiErrors(send.error))[0] : ""}
      onRemarks={setRemarks}
      onAdd={() => setCameraOpen(true)}
      onRemove={(photo) => changePhotos(photos.filter((p) => p !== photo))}
      onSubmit={() => send.mutate()}
      onBack={leave}
    />
  );
}

function useDeviceInfo() {
  const [device, setDevice] = useState(() => describeUserAgent(navigator.userAgent));
  useEffect(() => {
    getDeviceInfo().then(setDevice);
  }, []);
  return device;
}

/** Makes addresses for showing photos on screen, and frees their memory when the page closes. */
function usePhotoUrls() {
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  return (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };
}
