import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { LuArrowLeft, LuCirclePlus, LuFileText } from 'react-icons/lu';
import Sidebar from '../components/layout/Sidebar';
import './MakeContestQuestion.css'; // Reuse form styles

export default function MakeContestQuestionNext() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const contestData = location.state?.contestData || (() => {
    const saved = sessionStorage.getItem('cc_contestData');
    return saved ? JSON.parse(saved) : null;
  })();

  const [user, setUser] = useState({
    name: localStorage.getItem('topkorbo_name') || '',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student'
  });

  useEffect(() => {
    const token = localStorage.getItem('topkorbo_token');
    if (!token) { navigate('/'); return; }
    const role = localStorage.getItem('topkorbo_role');
    if (role !== 'teacher') { navigate('/dashboard'); return; }
    // If no contest data was passed, redirect back to the create contest page
    if (!contestData) { navigate('/make-contest-question'); return; }
  }, [navigate, contestData]);

  return (
    <div className="cc-page">
      <Sidebar activeTab="make-contest-question" user={user} />

      <main className="cc-page__content">
        <header className="tp-head">
          <div className="tp-head__copy">
            <p className="tp-head__eyebrow tp-head__eyebrow--step">
              {language === 'en' ? 'Step 2 of 3 · Questions' : 'ধাপ ২/৩ · প্রশ্ন'}
            </p>
            <h1 className="tp-head__title">
              {language === 'en' ? 'Contest details saved' : 'কনটেস্টের তথ্য সংরক্ষিত'}
            </h1>
            <p className="tp-head__sub">
              {contestData?.name
                ? (language === 'en' ? `${contestData.name} is ready for questions.` : `${contestData.name} এখন প্রশ্নের জন্য প্রস্তুত।`)
                : (language === 'en' ? 'The contest is ready for questions.' : 'কনটেস্টটি প্রশ্নের জন্য প্রস্তুত।')}
            </p>
          </div>
        </header>

        <section className="tp-card cc-next" aria-label={language === 'en' ? 'Next step' : 'পরের ধাপ'}>
          <span className="tp-empty__icon"><LuFileText size={18} aria-hidden="true" /></span>
          <div className="cc-next__copy">
            <h2 className="tp-card__title">{language === 'en' ? 'Add questions next' : 'এবার প্রশ্ন যোগ করুন'}</h2>
            <p className="tp-card__sub">
              {language === 'en'
                ? 'Write new questions or pick them from the question bank. You can come back and change the details first.'
                : 'নতুন প্রশ্ন লিখুন বা প্রশ্ন ব্যাংক থেকে বাছাই করুন। চাইলে আগে বিবরণ বদলাতে পারেন।'}
            </p>
          </div>
          <div className="tp-head__actions">
            <button type="button" className="tp-btn tp-btn--secondary" onClick={() => navigate('/make-contest-question')}>
              <LuArrowLeft size={16} aria-hidden="true" />
              {language === 'en' ? 'Back to details' : 'বিবরণে ফিরে যান'}
            </button>
            <button
              type="button"
              className="tp-btn tp-btn--primary"
              onClick={() => navigate('/make-contest-question/next-two', { state: { contestData } })}
            >
              <LuCirclePlus size={16} aria-hidden="true" />
              {language === 'en' ? 'Add questions' : 'প্রশ্ন যোগ করুন'}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
