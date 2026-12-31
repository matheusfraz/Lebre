import type { ReactNode } from 'react';
import { AppText, SectionHeader, Sticker } from '@/components';

interface ProfileAboutProps {
  description: string | null | undefined;
  /** Stands in while there is nothing written. */
  children?: ReactNode;
}

/** What a professional says about their work. */
export function ProfileAbout({ description, children }: ProfileAboutProps) {
  if (!description && !children) return null;
  return (
    <>
      <SectionHeader title="Sobre mim" />
      {description ? (
        <Sticker shadow={false} contentStyle={{ padding: 18 }}>
          <AppText>{description}</AppText>
        </Sticker>
      ) : (
        children
      )}
    </>
  );
}
