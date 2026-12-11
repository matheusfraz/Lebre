import { View } from 'react-native';
import { AppText } from '@/components';
import { colors, font, spacing } from '@/theme';

/** `**bold**` inside a line. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <AppText key={i} style={{ fontWeight: font.bold }}>
            {part}
          </AppText>
        ) : (
          part
        ),
      )}
    </>
  );
}

/**
 * The markdown subset the API sends for the legal texts: blocks split by blank lines, `## heading`,
 * lists of `- item` lines, `**bold**` and plain paragraphs.
 */
export function LegalText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <View style={{ gap: spacing.md }}>
      {blocks.map((block, i) => {
        if (block.startsWith('## ')) {
          return (
            <AppText key={i} variant="h3" accessibilityRole="header" style={{ marginTop: spacing.sm }}>
              {block.slice(3)}
            </AppText>
          );
        }
        const lines = block.split('\n');
        if (lines.every((l) => l.startsWith('- '))) {
          return (
            <View key={i} style={{ gap: spacing.sm }}>
              {lines.map((l, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <AppText color={colors.muted}>•</AppText>
                  <AppText style={{ flex: 1 }}>
                    <Inline text={l.slice(2)} />
                  </AppText>
                </View>
              ))}
            </View>
          );
        }
        return (
          <AppText key={i}>
            <Inline text={block} />
          </AppText>
        );
      })}
    </View>
  );
}
