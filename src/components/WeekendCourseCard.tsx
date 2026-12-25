import { COURSE_RECHECK_NOTICE } from "@/lib/expression-guard";
import type { ExternalSearchLink, WeekendCourse } from "@/types/silent-village";

interface WeekendCourseCardProps {
  course: WeekendCourse | null;
  regionName: string;
  externalSearchLinks?: readonly ExternalSearchLink[];
  isSample?: boolean;
}

export function WeekendCourseCard({
  course,
  regionName,
  externalSearchLinks = [],
  isSample = false,
}: WeekendCourseCardProps) {
  if (!course && !isSample && externalSearchLinks.length > 0) {
    return (
      <section className="panel" aria-labelledby="course-heading">
        <div className="section-heading">
          <h2 id="course-heading" style={{ margin: 0, fontSize: "1.0625rem" }}>
            여행 정보 찾아보기
          </h2>
          <span className="caveat-tag">외부 공식 검색</span>
        </div>
        <p className="course-summary">
          확인하지 않은 장소나 코스를 지어내지 않습니다. 아래 지도 검색 두 곳에서{" "}
          {regionName}의 실제 명소·운영시간·교통편을 바로 확인해 보세요.
        </p>
        <div className="external-link-list">
          {externalSearchLinks.map((item, idx) => (
            <a
              key={item.provider}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={
                idx === 0
                  ? "btn btn-primary external-link-btn"
                  : "btn external-link-btn"
              }
            >
              <span>{item.label}</span>
              <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
        <p className="course-notice">
          {COURSE_RECHECK_NOTICE.replace("제안 코스의 ", "")}
        </p>
      </section>
    );
  }

  if (!course) {
    return (
      <section className="panel" aria-labelledby="course-heading">
        <h2 id="course-heading" className="section-heading">
          주말 코스 제안
        </h2>
        <div className="empty-state">
          <p>{regionName}의 주말 코스는 아직 준비 중입니다.</p>
          <p style={{ marginBottom: 0, fontSize: "0.8125rem" }}>
            확인되지 않은 가상 장소나 영업시간을 임의로 채우지 않습니다.
          </p>
        </div>
        <p className="course-notice">
          {COURSE_RECHECK_NOTICE.replace("제안 코스의 ", "")}
        </p>
      </section>
    );
  }

  return (
    <section className="panel" aria-labelledby="course-heading">
      <div className="section-heading">
        <h2 id="course-heading" style={{ margin: 0, fontSize: "1.0625rem" }}>
          주말 코스 제안
        </h2>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className="course-badge">{course.sourceLabel}</span>
          <span className="caveat-tag">{course.durationLabel}</span>
        </div>
      </div>

      <h3 style={{ margin: "0 0 6px", fontSize: "1rem" }}>{course.title}</h3>
      <p className="course-summary">{course.summary}</p>

      <ol className="course-stops">
        {course.stops.map((stop) => (
          <li key={`${course.courseId}-${stop.order}`} className="course-stop">
            <span className="course-stop-num" aria-hidden="true">
              {stop.order}
            </span>
            <div>
              <div className="course-stop-meta tabular-nums">
                {stop.dayLabel} · {stop.timeHint}
                {stop.stayMinutes !== null ? ` · 약 ${stop.stayMinutes}분` : ""}
              </div>
              <p className="course-stop-title">{stop.title}</p>
              <p className="course-stop-note">{stop.note}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="course-notice">{course.verificationNotice || COURSE_RECHECK_NOTICE}</p>
    </section>
  );
}
