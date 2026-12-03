import { useState } from "react";
import { Button, Modal } from "@/components/ui";
import type { NvrConfig } from "../types/integrations.types";

interface NvrSnapshotsModalProps {
  nvr: NvrConfig;
  onClose: () => void;
}

/** Modal showing live Dahua snapshots across all discovered camera channels. */
export function NvrSnapshotsModal({ nvr, onClose }: NvrSnapshotsModalProps) {
  const [stamp] = useState(() => Date.now());
  const [failedChannels, setFailedChannels] = useState<Record<number, boolean>>({});
  const channels = nvr.metadata?.channels ?? [];

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={`Cámaras de ${nvr.name}`}
      subtitle={`${channels.length} canal(es) descubiertos`}
    >
      {channels.length === 0 ? (
        <p className="py-6 text-center text-xs text-secondary">
          Prueba la conexión primero para descubrir los canales del NVR.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map((chMeta) => {
            const ch = chMeta.channel;
            const failed = Boolean(failedChannels[ch]);
            return (
              <figure
                key={ch}
                className="overflow-hidden rounded-lg border border-border bg-background/60"
              >
                {failed ? (
                  <div className="flex h-40 items-center justify-center text-xs text-secondary">
                    Sin imagen disponible
                  </div>
                ) : (
                  <img
                    src={`/api/nvrs/${encodeURIComponent(nvr.id)}/snapshot/${ch}?t=${stamp}`}
                    alt={`Canal ${ch}`}
                    loading="lazy"
                    className="h-40 w-full object-cover"
                    onError={() =>
                      setFailedChannels((prev) => ({ ...prev, [ch]: true }))
                    }
                  />
                )}
                <figcaption className="px-2.5 py-1.5 text-xs text-primary">
                  Canal {ch}
                  {chMeta.name ? ` · ${chMeta.name}` : ""}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </Modal>
  );
}
