import { Text, View } from 'react-native';

const AVATAR_TONES = [
  { bg: 'bg-forest-50', text: 'text-forest-700' },
  { bg: 'bg-sky-100', text: 'text-sky-700' },
  { bg: 'bg-amber-100', text: 'text-amber-700' },
  { bg: 'bg-safety-100', text: 'text-safety-600' },
] as const;

export function memberInitials(displayName: string | null | undefined, username: string | null | undefined): string {
  const source = (displayName ?? '').trim() || (username ?? '').trim();
  if (!source) return 'R';
  const parts = source.split(/[\s_.]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function memberShortName(
  displayName: string | null | undefined,
  username: string | null | undefined,
): string {
  const cleanDisplay = (displayName ?? '').trim();
  if (cleanDisplay) return cleanDisplay.split(/\s+/)[0] ?? cleanDisplay;
  return (username ?? 'Randonneur').trim();
}

type MemberItem = {
  id: string;
  displayName?: string | null;
  username?: string | null;
};

/** Pile d'avatars ronds pastel chevauchés (CR, ML, TD + compteur de surplus éventuel). */
export function MemberAvatarGroup({
  members,
  maxVisible = 4,
  size = 'md',
}: {
  members: readonly MemberItem[];
  maxVisible?: number;
  size?: 'sm' | 'md';
}) {
  const shown = members.slice(0, maxVisible);
  const extra = Math.max(0, members.length - shown.length);
  const boxClass = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textClass = size === 'sm' ? 'text-[10px]' : 'text-[11px]';

  return (
    <View className="flex-row items-center">
      {shown.map((m, idx) => {
        const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
        return (
          <View
            key={m.id}
            style={idx > 0 ? { marginLeft: -8 } : undefined}
            className={`${boxClass} items-center justify-center rounded-full border-2 border-surface ${tone.bg}`}
          >
            <Text className={`${textClass} font-extrabold ${tone.text}`}>
              {memberInitials(m.displayName, m.username)}
            </Text>
          </View>
        );
      })}
      {extra > 0 ? (
        <View
          style={{ marginLeft: -8 }}
          className={`${boxClass} items-center justify-center rounded-full border-2 border-surface bg-surface-raised`}
        >
          <Text className={`${textClass} font-bold tabular-nums text-content-muted`}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}
