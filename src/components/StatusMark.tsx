import type { MentionStatus } from "@/types/silent-village";

interface StatusMarkProps {
  status: MentionStatus;
  size?: number;
  className?: string;
}

/**
 * 5개 상태를 색 외에 기하학적 모양으로도 구분하는 접근성 도형 마크.
 * - silent: 속 빈 원 (○)
 * - low: 반 채운 원 (◐)
 * - active: 꽉 찬 원 (●)
 * - no_question: 가로 대시 (—)
 * - insufficient_data: 사선 프레임 안 물음표 (?)
 */
export function StatusMark({ status, size = 18, className }: StatusMarkProps) {
  return (
    <span className={className ? `status-mark ${className}` : "status-mark"} aria-hidden="true">
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {status === "silent" && (
          <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="2.4" />
        )}
        {status === "landmark_only" && (
          <polygon
            points="10,2.6 17.4,10 10,17.4 2.6,10"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        )}
        {status === "low" && (
          <>
            <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="2.2" />
            <path d="M10 3.5A6.5 6.5 0 0 0 10 16.5Z" fill="currentColor" />
          </>
        )}
        {status === "active" && <circle cx="10" cy="10" r="7" fill="currentColor" />}
        {status === "no_question" && (
          <rect x="3" y="8.5" width="14" height="3" rx="1" fill="currentColor" />
        )}
        {status === "insufficient_data" && (
          <>
            <rect
              x="2"
              y="2"
              width="16"
              height="16"
              rx="2"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <text
              x="10"
              y="14.5"
              textAnchor="middle"
              fill="currentColor"
              fontSize="12"
              fontWeight="800"
              fontFamily="sans-serif"
            >
              ?
            </text>
          </>
        )}
      </svg>
    </span>
  );
}
