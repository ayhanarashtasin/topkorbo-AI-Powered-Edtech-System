import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { LuArrowLeft, LuCircleCheck } from 'react-icons/lu';
import Sidebar from '../components/layout/Sidebar';
import toast from 'react-hot-toast';
import './MakeContestQuestion.css';
import './MakeContestQuestionNextTwo.css';

export default function MakeContestQuestionConfirm() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const contestData = location.state?.contestData || (() => {
    const saved = sessionStorage.getItem('cc_contestData');
    return saved ? JSON.parse(saved) : null;
  })();

  const confirmedQuestions = location.state?.confirmedQuestions || (() => {
    const saved = sessionStorage.getItem('cc_confirmedQuestions');
    return saved ? JSON.parse(saved) : [];
  })();

  const qbankSelections = location.state?.qbankSelections || (() => {
    const saved = sessionStorage.getItem('cc_qbankSelections');
    return saved ? JSON.parse(saved) : null;
  })();

  const [user, setUser] = useState({
    name: localStorage.getItem('topkorbo_name') || '',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student'
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditing = sessionStorage.getItem('cc_isEditing') === 'true';

  // ── Auth Guard ──
  useEffect(() => {
    const token = localStorage.getItem('topkorbo_token');
    if (!token) { navigate('/'); return; }
    const role = localStorage.getItem('topkorbo_role');
    if (role !== 'teacher') { navigate('/dashboard'); return; }
    if (!contestData) { navigate('/make-contest-question'); return; }
  }, [navigate, contestData]);

  const handleSubmitContest = async () => {
    setIsSubmitting(true);
    try {
      const token = localStorage.getItem('topkorbo_token');
      if (!token) {
        toast.error(language === 'en' ? 'Session expired. Please log in.' : 'সেশন শেষ হয়ে গেছে। অনুগ্রহ করে লগইন করুন।');
        setIsSubmitting(false);
        return;
      }

      const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      
      const payload = {
        ...contestData,
        qbankSelections,
        confirmedQuestions
      };

      const isEditing = sessionStorage.getItem('cc_isEditing') === 'true';
      const editingId = sessionStorage.getItem('cc_editingContestId');
      const url = isEditing ? `${API_BASE}/contests/${editingId}` : `${API_BASE}/contests/create`;
      const method = isEditing ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      const resData = await response.json();
      if (response.ok) {
        toast.success(isEditing 
          ? (language === 'en' ? 'Contest updated' : 'কনটেস্ট সফলভাবে আপডেট হয়েছে') 
          : (language === 'en' ? 'Contest published' : 'কনটেস্ট সফলভাবে তৈরি হয়েছে')
        );
        
        // Clear all contest setup session storage items
        sessionStorage.removeItem('cc_contestName');
        sessionStorage.removeItem('cc_contestDate');
        sessionStorage.removeItem('cc_durationHours');
        sessionStorage.removeItem('cc_durationMinutes');
        sessionStorage.removeItem('cc_startHour');
        sessionStorage.removeItem('cc_startMinute');
        sessionStorage.removeItem('cc_startPeriod');
        sessionStorage.removeItem('cc_timezone');
        sessionStorage.removeItem('cc_level');
        sessionStorage.removeItem('cc_selectedSubjects');
        sessionStorage.removeItem('cc_selectedAdmission');
        sessionStorage.removeItem('cc_varsitySubtype');
        sessionStorage.removeItem('cc_questionType');
        sessionStorage.removeItem('cc_contestData');
        sessionStorage.removeItem('cc_qbankSelections');
        sessionStorage.removeItem('cc_confirmedQuestions');
        sessionStorage.removeItem('cc_qbank_step');
        sessionStorage.removeItem('cc_qbank_selectedSubjectIds');
        sessionStorage.removeItem('cc_qbank_selectedChapters');
        sessionStorage.removeItem('cc_qbank_topicsMap');
        sessionStorage.removeItem('cc_qbank_selectedTopics');
        sessionStorage.removeItem('cc_qbank_selectedQuestionIds');
        sessionStorage.removeItem('cc_qbankQuestions');
        sessionStorage.removeItem('cc_isEditing');
        sessionStorage.removeItem('cc_editingContestId');

        navigate('/make-contest-question');
      } else {
        toast.error(resData.message || (language === 'en' ? 'Failed to submit contest' : 'কনটেস্ট জমা দিতে ব্যর্থ হয়েছে'));
      }
    } catch (err) {
      console.error('Error submitting contest:', err);
      toast.error(language === 'en' ? 'Network error. Please try again.' : 'নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  const en = language === 'en';
  const formatLabels = { mcq: 'MCQ', cq: 'CQ', written: en ? 'Written' : 'লিখিত', both: en ? 'MCQ and CQ or written' : 'MCQ এবং CQ/লিখিত' };
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(`${dateStr}T00:00:00`);
    return Number.isNaN(d.getTime())
      ? dateStr
      : d.toLocaleDateString(en ? 'en-GB' : 'bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };
  const formatDuration = (duration = {}) => {
    const hours = Number(duration.hours) || 0;
    const minutes = Number(duration.minutes) || 0;
    if (!en) return `${hours} ঘণ্টা ${minutes} মিনিট`;
    return [hours ? `${hours} hr` : '', minutes ? `${minutes} min` : ''].filter(Boolean).join(' ') || '0 min';
  };
  const start = contestData?.startTime || {};
  const startLabel = `${start.hour}:${String(start.minute ?? 0).padStart(2, '0')} ${start.period || ''}`.trim();
  const levelLabel = contestData
    ? `${String(contestData.level || '').toUpperCase() === 'HSC' ? 'HSC' : (en ? 'Admission' : 'এডমিশন')}${contestData.admissionType ? ` · ${contestData.admissionType}${contestData.admissionSubtype ? ` (${contestData.admissionSubtype === 'arts' ? 'humanities' : contestData.admissionSubtype})` : ''}` : ''}`
    : '';
  const bankCount = (qbankSelections || []).reduce((sum, sel) => sum + (sel.questionIds?.length || 0), 0);
  const totalCount = confirmedQuestions.length + bankCount;

  return (
    <div className="cc-page">
      <Sidebar activeTab="make-contest-question" user={user} />

      <main className="cc-page__content">
        <header className="tp-head">
          <div className="tp-head__copy">
            <p className="tp-head__eyebrow tp-head__eyebrow--step">
              {isEditing ? (en ? 'Editing · Review' : 'এডিট · পর্যালোচনা') : (en ? 'Step 3 of 3 · Review' : 'ধাপ ৩/৩ · পর্যালোচনা')}
            </p>
            <h1 className="tp-head__title">
              {isEditing ? (en ? 'Review your changes' : 'পরিবর্তনগুলো দেখে নিন') : (en ? 'Review and publish' : 'দেখে নিন ও প্রকাশ করুন')}
            </h1>
            <p className="tp-head__sub">
              {isEditing
                ? (en ? 'Check the details and questions, then save the contest.' : 'বিবরণ ও প্রশ্ন দেখে কনটেস্ট সংরক্ষণ করুন।')
                : (en ? 'Students see this contest once you publish it.' : 'প্রকাশ করার পর শিক্ষার্থীরা কনটেস্টটি দেখতে পাবে।')}
            </p>
          </div>
        </header>

        <div className="cc-review">
          <section className="tp-card" aria-labelledby="cc-review-details">
            <div className="tp-card__head">
              <h2 className="tp-card__title" id="cc-review-details">{en ? 'Details' : 'কনটেস্টের বিবরণ'}</h2>
            </div>
            {contestData && (
              <dl className="cc-review__list">
                <div>
                  <dt>{en ? 'Name' : 'কনটেস্টের নাম'}</dt>
                  <dd>{contestData.name}</dd>
                </div>
                <div>
                  <dt>{en ? 'Date' : 'তারিখ'}</dt>
                  <dd>{formatDate(contestData.date)}</dd>
                </div>
                <div>
                  <dt>{en ? 'Starts' : 'শুরুর সময়'}</dt>
                  <dd>
                    {startLabel}
                    {start.timezone && start.timezone !== 'Asia/Dhaka' ? <span className="tp-meta"> {start.timezone}</span> : null}
                  </dd>
                </div>
                <div>
                  <dt>{en ? 'Duration' : 'সময়কাল'}</dt>
                  <dd>{formatDuration(contestData.duration)}</dd>
                </div>
                <div>
                  <dt>{en ? 'Level' : 'লেভেল'}</dt>
                  <dd>{levelLabel}</dd>
                </div>
                {contestData.subjects?.length > 0 && (
                  <div>
                    <dt>{en ? 'Subjects' : 'বিষয়সমূহ'}</dt>
                    <dd className="cc-review__tags">
                      {contestData.subjects.map((subject) => (
                        <span key={subject} className="tp-badge tp-badge--plain">{subject}</span>
                      ))}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{en ? 'Question type' : 'প্রশ্নের ফরম্যাট'}</dt>
                  <dd>{formatLabels[contestData.questionType] || contestData.questionType}</dd>
                </div>
              </dl>
            )}
          </section>

          <section className="tp-card" aria-labelledby="cc-review-questions">
            <div className="tp-card__head">
              <h2 className="tp-card__title" id="cc-review-questions">{en ? 'Questions' : 'প্রশ্নসমূহ'}</h2>
              <span className="tp-card__meta">{en ? `${totalCount} in total` : `মোট ${totalCount}টি`}</span>
            </div>

            <div className="cc-review__counts">
              <div className="tp-stat">
                <span className="tp-stat__label">{en ? 'Written for this contest' : 'এই কনটেস্টের জন্য লেখা'}</span>
                <span className="tp-stat__value">{confirmedQuestions.length}</span>
              </div>
              <div className="tp-stat">
                <span className="tp-stat__label">{en ? 'From the question bank' : 'প্রশ্ন ব্যাংক থেকে'}</span>
                <span className="tp-stat__value">{bankCount}</span>
              </div>
            </div>

            {qbankSelections && qbankSelections.length > 0 ? (
              <ul className="cc-review__bank">
                {qbankSelections.map((sel, idx) => {
                  const chapterNames = (sel.chapters || []).map((ch) => ch?.name).filter(Boolean);
                  return (
                    <li key={idx}>
                      <span className="cc-review__bank-title">
                        {sel.subject ? `${sel.subject}${sel.paper ? ` (${sel.paper})` : ''}` : (en ? 'Selected questions' : 'নির্বাচিত প্রশ্ন')}
                      </span>
                      <span className="tp-meta">
                        {sel.questionIds?.length || 0} {en ? 'questions' : 'টি প্রশ্ন'}
                        {chapterNames.length > 0 ? ` · ${chapterNames.join(', ')}` : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="tp-meta cc-review__none">{en ? 'No questions picked from the bank' : 'প্রশ্ন ব্যাংক থেকে কোনো প্রশ্ন নেওয়া হয়নি'}</p>
            )}

            {totalCount === 0 ? (
              <div className="tp-notice" role="status">
                {en ? 'This contest has no questions yet.' : 'এই কনটেস্টে এখনো কোনো প্রশ্ন নেই।'}
              </div>
            ) : null}
          </section>
        </div>

        <div className="cc-review__actions">
          <button
            type="button"
            className="tp-btn tp-btn--secondary"
            disabled={isSubmitting}
            onClick={() => navigate('/make-contest-question/next-two', { state: { contestData, qbankSelections } })}
          >
            <LuArrowLeft size={16} aria-hidden="true" />
            {en ? 'Back to questions' : 'প্রশ্নে ফিরে যান'}
          </button>

          <button
            type="button"
            className="tp-btn tp-btn--primary"
            disabled={isSubmitting}
            onClick={handleSubmitContest}
          >
            <LuCircleCheck size={16} aria-hidden="true" />
            {isSubmitting
              ? (en ? 'Saving…' : 'সংরক্ষণ করা হচ্ছে…')
              : (isEditing ? (en ? 'Save contest' : 'কনটেস্ট সংরক্ষণ করুন') : (en ? 'Publish contest' : 'কনটেস্ট প্রকাশ করুন'))}
          </button>
        </div>
      </main>
    </div>
  );
}
