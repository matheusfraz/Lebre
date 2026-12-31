import type { WorkPhoto } from '@lebre/shared';
import { Flag, Pencil } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { PhotoViewer, SectionHeader, ViewerButton } from '@/components';
import { WorkPhotoGrid } from './WorkPhotoGrid';

interface WorkPhotosProps {
  photos: WorkPhoto[];
  /** On my own profile. */
  onEdit?: () => void;
  /** On someone else's profile, about the photo open on the screen. */
  onReport?: (photo: WorkPhoto) => void;
  /** Stands in while there are no photos. Without it the section is not shown. */
  children?: ReactNode;
}

/** "Trabalhos feitos" on a professional's profile: small photos, and the full one with its caption on a tap. */
export function WorkPhotos({ photos, onEdit, onReport, children }: WorkPhotosProps) {
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length && !children) return null;

  function report() {
    const photo = open === null ? undefined : photos[open];
    setOpen(null);
    // The viewer closes first: on iOS a screen does not open over a closing modal.
    if (photo) setTimeout(() => onReport?.(photo), 350);
  }

  return (
    <>
      <SectionHeader
        title="Trabalhos feitos"
        action={onEdit && photos.length ? 'Editar' : undefined}
        actionIcon={Pencil}
        onAction={onEdit}
      />
      {photos.length ? <WorkPhotoGrid photos={photos} onPress={setOpen} actionLabel="Ampliar foto" /> : children}
      <PhotoViewer
        photos={photos.map((p) => p.url)}
        captions={photos.map((p) => p.caption)}
        open={open}
        onChange={setOpen}
        action={onReport && <ViewerButton icon={Flag} label="Denunciar foto" onPress={report} />}
      />
    </>
  );
}
