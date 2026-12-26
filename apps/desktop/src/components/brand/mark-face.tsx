/**
 * The eyes and the light of the lamp, drawn over `mark-base.svg`. `styles/mark.css` moves them.
 * The numbers are those of `kloster-mark.svg`, which `scripts/brand/draw.py` draws. The site uses this too.
 */
export function MarkFace() {
  return (
    <svg viewBox="-70 44 164 164" aria-hidden="true">
      <circle className="mark-light" cx="71.37" cy="85" r="26" fill="#FF6B4A" />
      <path
        className="mark-eyes"
        d="M-20.74 126.53V143M20.74 126.53V143"
        fill="none"
        stroke="#FFF8E8"
        strokeWidth="16.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
