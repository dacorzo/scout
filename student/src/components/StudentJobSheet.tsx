import { router } from "expo-router";

import { JobDetailSheet } from "@/components/JobDetailSheet";
import { INTERVIEWS } from "@/lib/interviews";
import { findJob } from "@/lib/jobs";
import { OFFERS } from "@/lib/offers";
import { isPriority, store, useStudent } from "@/lib/student-store";

/**
 * The vacancy detail wired to the student store: Guardar / Eliminar, prioridad,
 * "Me interesa", rechazar invitación. Used by Guardadas and Notificaciones.
 * (Descubrir wires its own, because sending or declining also moves its deck.)
 */
export function StudentJobSheet({ jobId, onClose, onOpenJob, closeOnRemove }: { jobId: string | null; onClose: () => void; onOpenJob: (id: string) => void; closeOnRemove?: boolean }) {
  const student = useStudent();
  const job = jobId ? (findJob(jobId) ?? null) : null;

  return (
    <JobDetailSheet
      job={job}
      saved={!!(jobId && student.saved[jobId])}
      priority={!!jobId && isPriority(student, jobId)}
      stage={(jobId && student.apps[jobId]?.stage) || 0}
      onClose={onClose}
      onOpenJob={(j) => onOpenJob(j.id)}
      onViewInterview={
        jobId && (INTERVIEWS[jobId] || (student.account === "live" && student.pids[jobId]))
          ? (j) => {
              onClose();
              router.push({ pathname: "/interview", params: { id: j.id } });
            }
          : undefined
      }
      onViewOffer={
        jobId && (OFFERS[jobId] || (student.account === "live" && student.pids[jobId]))
          ? (j) => {
              onClose();
              router.push({ pathname: "/offer", params: { id: j.id } });
            }
          : undefined
      }
      onCompleteApplication={(j) => {
        onClose();
        router.push({ pathname: "/apply", params: { id: j.id } });
      }}
      onSave={() => jobId && store.save(jobId)}
      onRemove={() => {
        if (!jobId) return;
        store.remove(jobId);
        if (closeOnRemove) onClose();
      }}
      onTogglePriority={() => jobId && store.togglePriority(jobId)}
      onDecline={(j) => {
        store.decline(j.id);
        onClose();
      }}
      onContinue={() => {
        onClose();
        router.navigate("/discover");
      }}
      onViewApps={() => {
        onClose();
        router.navigate("/saved"); // closest thing to "mis postulaciones" for now
      }}
    />
  );
}
