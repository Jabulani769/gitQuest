/** Avatar colour choices for S1 (designs/mvp/desktop/s1-profile-setup.png). */
export interface AvatarColor {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
}

export const AVATAR_COLORS: readonly AvatarColor[] = [
  { id: "indigo", label: "Indigo", hex: "#4f46e5" },
  { id: "teal", label: "Teal", hex: "#0f766e" },
  { id: "orange", label: "Orange", hex: "#ea580c" },
  { id: "purple", label: "Purple", hex: "#9333ea" },
  { id: "slate", label: "Slate", hex: "#64748b" },
];

export function avatarColorHex(colorId: string): string {
  return (
    AVATAR_COLORS.find((color) => color.id === colorId)?.hex ?? AVATAR_COLORS[0]?.hex ?? "#4f46e5"
  );
}

/** Display initials: first two letters of the name (design avatar shows "AD" for Ada). */
export function getInitials(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "");
  return (letters.slice(0, 2) || "?").toUpperCase();
}
