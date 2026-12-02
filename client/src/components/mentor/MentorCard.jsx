import { HiCheckCircle, HiClock } from 'react-icons/hi';
import MentorAvatar from './MentorAvatar';
import { RatingDisplay } from './RatingStars';
import { formatRating, formatReviewCount, getConnectionDetails } from './mentorPresentation';
import { useLanguage } from '../../hooks/useLanguage';

const MAX_VISIBLE_GUIDANCE_AREAS = 3;

function StatusIcon({ tone }) {
  if (tone === 'connected') return <HiCheckCircle size={15} aria-hidden="true" />;
  if (tone === 'pending') return <HiClock size={15} aria-hidden="true" />;
  return <span className="find-mentor-status__dot" aria-hidden="true" />;
}

export default function MentorCard({ mentor, onOpen }) {
  const { t } = useLanguage();
  const connection = getConnectionDetails(mentor.connectionStatus);
  const guidanceAreas = mentor.interestedToGuide?.length ? mentor.interestedToGuide : [t('mentor.directory.general_guidance')];
  const visibleGuidanceAreas = guidanceAreas.slice(0, MAX_VISIBLE_GUIDANCE_AREAS);
  const hiddenGuidanceAreaCount = guidanceAreas.length - visibleGuidanceAreas.length;
  const mentorName = mentor.name || t('mentor.directory.mentor');
  const mentorTitleId = `mentor-${mentor._id}-title`;

  return (
    <article className="find-mentor-card" aria-labelledby={mentorTitleId}>
      <div className="find-mentor-card__identity">
        <MentorAvatar mentor={mentor} />
        <div className="find-mentor-card__identity-copy">
          <h3 id={mentorTitleId}>{mentorName}</h3>
          <span>{mentor.universityName || t('mentor.directory.no_university')}</span>
          {mentor.department ? <span>{mentor.department}</span> : null}
        </div>
      </div>

      <div className="find-mentor-card__guidance">
        <p className="find-mentor-card__section-label">{t('mentor.directory.guidance')}</p>
        <div className="find-mentor-tags">
          {visibleGuidanceAreas.map((item) => <span key={item}>{item}</span>)}
          {hiddenGuidanceAreaCount > 0 ? <span>+{hiddenGuidanceAreaCount}</span> : null}
        </div>
      </div>

      <div className="find-mentor-card__comparison">
        <span className="find-mentor-card__rating-summary" lang="en">
          <RatingDisplay value={mentor.averageRating} />
          <strong>{mentor.averageRating ? formatRating(mentor.averageRating) : 'New'}</strong>
          <span>({formatReviewCount(mentor.reviewCount)})</span>
        </span>
        <span className={`find-mentor-status find-mentor-status--${connection.tone}`} lang="en">
          <StatusIcon tone={connection.tone} />
          {connection.statusLabel}
        </span>
      </div>

      <div className="find-mentor-card__actions">
        <button
          type="button"
          className="find-mentor-button find-mentor-button--secondary"
          onClick={() => onOpen(mentor._id, mentor)}
          aria-label={t('mentor.directory.profile_for', { name: mentorName })}
        >
          {t('mentor.directory.view_profile')}
        </button>
      </div>
    </article>
  );
}
