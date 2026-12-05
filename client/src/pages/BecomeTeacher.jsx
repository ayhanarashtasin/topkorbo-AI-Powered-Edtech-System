import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowRight, LuCircleAlert, LuClock, LuShieldCheck, LuTrophy, LuUpload } from 'react-icons/lu';
import { useLanguage } from '../hooks/useLanguage';
import Sidebar from '../components/layout/Sidebar';
import './BecomeTeacher.css';

export default function BecomeTeacher() {
  const { t, language } = useLanguage();

  const [user, setUser] = useState({
    name: localStorage.getItem('topkorbo_name') || 'Ayhan Arash Tasin',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || 'ayhan.arash.tasin@g.bracu.ac.bd',
    role: localStorage.getItem('topkorbo_role') || 'tutor',
    interestedToGuide: JSON.parse(localStorage.getItem('topkorbo_interestedToGuide') || '[]')
  });

  const [teacherApp, setTeacherApp] = useState({
    checkScript: false,
    checkScriptDetails: '',
    createQuestionBank: false,
    createQuestionBankSubjects: [],
    manageContest: false,
    manageContestDetails: '',
    takeIeltsSpeaking: false,
    takeIeltsSpeakingDetails: '',
    createIeltsQSet: false,
    createIeltsQSetDetails: '',
    aboutYou: ''
  });

  const [teacherAppStatus, setTeacherAppStatus] = useState(null); // null, 'pending', 'approved', 'rejected'
  const [teacherAppLoading, setTeacherAppLoading] = useState(false);
  const [teacherAppFetchLoading, setTeacherAppFetchLoading] = useState(true);
  const [teacherAppMsg, setTeacherAppMsg] = useState({ type: '', text: '' });
  const [profileLoading, setProfileLoading] = useState(true);

  // Sync profile details, verify session validity, and fetch teacher application in one call
  useEffect(() => {
    const token = localStorage.getItem('topkorbo_token');
    if (!token) {
      window.location.href = '/';
      return;
    }

    const fetchUserData = async () => {
      try {
        const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
        const response = await fetch(`${backendBaseUrl}/auth/me`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (response.status === 401) {
          localStorage.removeItem('topkorbo_token');
          localStorage.removeItem('topkorbo_name');
          localStorage.removeItem('topkorbo_avatar');
          localStorage.removeItem('topkorbo_email');
          localStorage.removeItem('topkorbo_role');
          localStorage.removeItem('topkorbo_interestedToGuide');
          window.location.href = '/';
          return;
        }

        const resData = await response.json();
        if (resData.success && resData.data) {
          setUser({
            name: resData.data.name,
            avatar: resData.data.avatar || '',
            email: resData.data.email,
            role: resData.data.role,
            interestedToGuide: resData.data.interestedToGuide || []
          });
          localStorage.setItem('topkorbo_name', resData.data.name);
          localStorage.setItem('topkorbo_avatar', resData.data.avatar || '');
          localStorage.setItem('topkorbo_email', resData.data.email);
          localStorage.setItem('topkorbo_role', resData.data.role);
          localStorage.setItem('topkorbo_interestedToGuide', JSON.stringify(resData.data.interestedToGuide || []));

          // Teacher application data is now included in the /auth/me response
          if (resData.teacherApplication) {
            const app = resData.teacherApplication;
            setTeacherApp({
              checkScript: app.checkScript || false,
              checkScriptDetails: app.checkScriptDetails || '',
              createQuestionBank: app.createQuestionBank || false,
              createQuestionBankSubjects: app.createQuestionBankSubjects || [],
              manageContest: app.manageContest || false,
              manageContestDetails: app.manageContestDetails || '',
              takeIeltsSpeaking: app.takeIeltsSpeaking || false,
              takeIeltsSpeakingDetails: app.takeIeltsSpeakingDetails || '',
              createIeltsQSet: app.createIeltsQSet || false,
              createIeltsQSetDetails: app.createIeltsQSetDetails || '',
              aboutYou: app.aboutYou || ''
            });
            setTeacherAppStatus(app.status);
          } else {
            setTeacherAppStatus(null);
          }
        }
      } catch (err) {
        console.error('Error fetching user data on teacher page:', err);
      } finally {
        setProfileLoading(false);
        setTeacherAppFetchLoading(false);
      }
    };

    fetchUserData();
  }, []);

  const handleSubjectCheckbox = (subj) => {
    setTeacherApp(prev => {
      const subjects = prev.createQuestionBankSubjects;
      const updated = subjects.includes(subj)
        ? subjects.filter(s => s !== subj)
        : [...subjects, subj];
      return { ...prev, createQuestionBankSubjects: updated };
    });
  };

  const guidesIelts = user.interestedToGuide && user.interestedToGuide.some(g => g.toUpperCase() === 'IELTS');
  const guidesOthers = user.interestedToGuide && user.interestedToGuide.some(g => g.toUpperCase() !== 'IELTS');
  const onlyIelts = guidesIelts && !guidesOthers;

  const toBnNum = (num) => {
    const bnNums = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return String(num).replace(/[0-9]/g, (digit) => bnNums[digit]);
  };

  const handleTeacherSubmit = async (e) => {
    e.preventDefault();

    const isEnglish = language === 'en';
    
    // 1. Verify at least one educator competency is checked
    const hasCompetency = teacherApp.checkScript || 
                          (!onlyIelts && teacherApp.createQuestionBank) || 
                          (!onlyIelts && teacherApp.manageContest) ||
                          (guidesIelts && teacherApp.takeIeltsSpeaking) ||
                          (guidesIelts && teacherApp.createIeltsQSet);
    if (!hasCompetency) {
      setTeacherAppMsg({
        type: 'error',
        text: isEnglish 
          ? 'Please enable and describe at least one competency.'
          : 'অনুগ্রহ করে অন্তত একটি শিক্ষাদান সংক্রান্ত যোগ্যতা সক্রিয় এবং বিবরণ পূরণ করুন।'
      });
      return;
    }

    // 2. Script details validation
    if (teacherApp.checkScript && (!teacherApp.checkScriptDetails || teacherApp.checkScriptDetails.trim().length < 15)) {
      setTeacherAppMsg({
        type: 'error',
        text: isEnglish 
          ? 'Please write at least 15 characters describing your script checking/grading experience.'
          : 'অনুগ্রহ করে আপনার পরীক্ষার খাতা দেখার অভিজ্ঞতা সম্পর্কে কমপক্ষে ১৫টি অক্ষর লিখুন।'
      });
      return;
    }

    // 3. Question bank subjects selection validation
    if (!onlyIelts && teacherApp.createQuestionBank && teacherApp.createQuestionBankSubjects.length === 0) {
      setTeacherAppMsg({
        type: 'error',
        text: isEnglish 
          ? 'Please select at least one specialized subject for the Question Bank.'
          : 'অনুগ্রহ করে প্রশ্ন ব্যাংক তৈরির জন্য কমপক্ষে একটি বিষয় নির্বাচন করুন।'
      });
      return;
    }

    // 4. Contest management details validation
    if (!onlyIelts && teacherApp.manageContest && (!teacherApp.manageContestDetails || teacherApp.manageContestDetails.trim().length < 15)) {
      setTeacherAppMsg({
        type: 'error',
        text: isEnglish 
          ? 'Please write at least 15 characters describing your contest management/quiz experience.'
          : 'অনুগ্রহ করে আপনার কুইজ বা কন্টেস্ট পরিচালনার অভিজ্ঞতা সম্পর্কে কমপক্ষে ১৫টি অক্ষর লিখুন।'
      });
      return;
    }

    // 5. IELTS Speaking details validation
    if (guidesIelts && teacherApp.takeIeltsSpeaking && (!teacherApp.takeIeltsSpeakingDetails || teacherApp.takeIeltsSpeakingDetails.trim().length < 15)) {
      setTeacherAppMsg({
        type: 'error',
        text: isEnglish
          ? 'Please write at least 15 characters describing your IELTS speaking mock test conducting experience.'
          : 'অনুগ্রহ করে আপনার আইইএলটিএস স্পিকিং মক টেস্ট নেওয়ার অভিজ্ঞতা সম্পর্কে কমপক্ষে ১৫টি অক্ষর লিখুন।'
      });
      return;
    }

    // 6. IELTS Question Set details validation
    if (guidesIelts && teacherApp.createIeltsQSet && (!teacherApp.createIeltsQSetDetails || teacherApp.createIeltsQSetDetails.trim().length < 15)) {
      setTeacherAppMsg({
        type: 'error',
        text: isEnglish
          ? 'Please write at least 15 characters describing your IELTS question creation experience.'
          : 'অনুগ্রহ করে আপনার আইইএলটিএস প্রশ্ন তৈরি করার অভিজ্ঞতা সম্পর্কে কমপক্ষে ১৫টি অক্ষর লিখুন।'
      });
      return;
    }

    // 7. About You biography validation
    if (!teacherApp.aboutYou || teacherApp.aboutYou.trim().length < 20) {
      setTeacherAppMsg({
        type: 'error',
        text: t('teacher.validation.about')
      });
      return;
    }

    setTeacherAppLoading(true);
    setTeacherAppMsg({ type: '', text: '' });

    try {
      const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const token = localStorage.getItem('topkorbo_token');
      const response = await fetch(`${backendBaseUrl}/auth/teacher-apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(teacherApp)
      });
      const resData = await response.json();
      if (resData.success) {
        setTeacherAppMsg({
          type: 'success',
          text: t('teacher.success')
        });
        setTeacherAppStatus('pending');
      } else {
        setTeacherAppMsg({
          type: 'error',
          text: resData.message || t('teacher.error')
        });
      }
    } catch (err) {
      console.error(err);
      setTeacherAppMsg({
        type: 'error',
        text: t('settings.network_error')
      });
    } finally {
      setTeacherAppLoading(false);
    }
  };

  const cardSections = [];

  // 1. Script Check (Always)
  cardSections.push({
    id: 'checkScript',
    type: 'toggle',
    titleEn: 'Can you grade or check student scripts?',
    titleBn: 'আপনি কি শিক্ষার্থীদের পরীক্ষার স্ক্রিপ্ট বা খাতা মূল্যায়ন করতে পারবেন?',
    descEn: 'Marking exam scripts and writing feedback students can act on',
    descBn: 'পরীক্ষার খাতা মূল্যায়ন করা, প্রয়োজনীয় সমাধান ও মতামত প্রদান।',
    checked: teacherApp.checkScript,
    onChange: (val) => setTeacherApp(prev => ({ ...prev, checkScript: val })),
    body: (
      <textarea
        className="teacher-field-textarea"
        placeholder={language === 'en' ? 'Boards, subjects and years you have graded' : 'আপনার স্ক্রিপ্ট দেখার অভিজ্ঞতা বর্ণনা করুন...'}
        value={teacherApp.checkScriptDetails}
        onChange={(e) => setTeacherApp(prev => ({ ...prev, checkScriptDetails: e.target.value }))}
        rows={3}
      />
    )
  });

  // 2. Question Bank (Only if not only IELTS)
  if (!onlyIelts) {
    cardSections.push({
      id: 'createQuestionBank',
      type: 'toggle',
      titleEn: 'Can you write questions for the question bank?',
      titleBn: 'আপনি কি প্রশ্ন ব্যাংক তৈরি করতে পারবেন?',
      descEn: 'Mock-test questions by subject, with worked solutions',
      descBn: 'মানসম্মত মক পরীক্ষার প্রশ্ন তৈরি করা, বিষয়ভিত্তিক কুইজ এবং বিস্তারিত ফিডব্যাক প্রদান।',
      checked: teacherApp.createQuestionBank,
      onChange: (val) => setTeacherApp(prev => ({ ...prev, createQuestionBank: val })),
      body: (
        <>
          <p className="teacher-field-label" id="teacher-subjects-label">
            {language === 'en' ? 'Subjects you teach' : 'বিশেষজ্ঞ বিষয়গুলো নির্বাচন করুন'}
          </p>
          <div className="subjects-grid" role="group" aria-labelledby="teacher-subjects-label">
            {['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English', 'ICT'].map(subj => (
              <label key={subj} className={`subject-tag-checkbox ${teacherApp.createQuestionBankSubjects.includes(subj) ? 'active' : ''}`}>
                <input
                  type="checkbox"
                  checked={teacherApp.createQuestionBankSubjects.includes(subj)}
                  onChange={() => handleSubjectCheckbox(subj)}
                  className="tp-sr-only"
                />
                <span>{subj}</span>
              </label>
            ))}
          </div>
        </>
      )
    });
  }

  // 3. Manage Contest (Only if not only IELTS)
  if (!onlyIelts) {
    cardSections.push({
      id: 'manageContest',
      type: 'toggle',
      titleEn: 'Can you run contests?',
      titleBn: 'আপনি কি অ্যাকাডেমিক প্রতিযোগিতা বা কন্টেস্ট আয়োজন করতে পারবেন?',
      descEn: 'Setting the paper and the timing, then following the live rankings',
      descBn: 'নিয়ম তৈরি করা, সমস্যা নির্বাচন, সময় নির্ধারণ এবং লাইভ লিডারবোর্ড মনিটর করা।',
      checked: teacherApp.manageContest,
      onChange: (val) => setTeacherApp(prev => ({ ...prev, manageContest: val })),
      body: (
        <textarea
          className="teacher-field-textarea"
          placeholder={language === 'en' ? 'Mock exams or quizzes you have organised' : 'আপনার কন্টেস্ট বা কুইজ পরিচালনার অভিজ্ঞতা বর্ণনা করুন...'}
          value={teacherApp.manageContestDetails}
          onChange={(e) => setTeacherApp(prev => ({ ...prev, manageContestDetails: e.target.value }))}
          rows={3}
        />
      )
    });
  }

  // 4. IELTS Speaking (If IELTS is chosen)
  if (guidesIelts) {
    cardSections.push({
      id: 'takeIeltsSpeaking',
      type: 'toggle',
      titleEn: 'Can you take IELTS speaking tests?',
      titleBn: 'আপনি কি আইইএলটিএস স্পিকিং পরীক্ষা নিতে পারবেন?',
      descEn: 'Online speaking mocks with band-score feedback',
      descBn: 'অনলাইনে স্পিকিং মক টেস্ট নেওয়া, মূল্যায়ন করা এবং ব্যান্ড স্কোরের ফিডব্যাক দেওয়া।',
      checked: teacherApp.takeIeltsSpeaking,
      onChange: (val) => setTeacherApp(prev => ({ ...prev, takeIeltsSpeaking: val })),
      body: (
        <textarea
          className="teacher-field-textarea"
          placeholder={language === 'en' ? 'Speaking tests you have taken or examined' : 'আইইএলটিএস স্পিকিং মক টেস্ট বা ইন্টারভিউ নেওয়ার অভিজ্ঞতা বিস্তারিত লিখুন...'}
          value={teacherApp.takeIeltsSpeakingDetails}
          onChange={(e) => setTeacherApp(prev => ({ ...prev, takeIeltsSpeakingDetails: e.target.value }))}
          rows={3}
        />
      )
    });
  }

  // 5. IELTS Question Set (If IELTS is chosen)
  if (guidesIelts) {
    cardSections.push({
      id: 'createIeltsQSet',
      type: 'toggle',
      titleEn: 'Can you write IELTS question sets?',
      titleBn: 'আপনি কি আইইএলটিএস প্রশ্ন সেট এবং বিস্তারিত সমাধান তৈরি করতে পারবেন?',
      descEn: 'Reading, listening, writing or speaking sets with model answers',
      descBn: 'মডেল উত্তর সহ আইইএলটিএস রিডিং, লিসেনিং, রাইটিং বা স্পিকিং সেট তৈরি করা।',
      checked: teacherApp.createIeltsQSet,
      onChange: (val) => setTeacherApp(prev => ({ ...prev, createIeltsQSet: val })),
      body: (
        <textarea
          className="teacher-field-textarea"
          placeholder={language === 'en' ? 'Sets you have written, and for which modules' : 'আইইএলটিএস প্রশ্ন সেট তৈরি এবং মডেল উত্তর লেখার অভিজ্ঞতা বিস্তারিত লিখুন...'}
          value={teacherApp.createIeltsQSetDetails}
          onChange={(e) => setTeacherApp(prev => ({ ...prev, createIeltsQSetDetails: e.target.value }))}
          rows={3}
        />
      )
    });
  }

  // 6. About You (Educator BIO) (Always)
  cardSections.push({
    id: 'aboutYou',
    type: 'direct',
    titleEn: 'About you',
    titleBn: 'আপনার সম্পর্কে (শিক্ষক পরিচিতি)',
    descEn: 'Your teaching background, results and the students you have guided. An admin reads this.',
    descBn: 'আপনার শিক্ষাদান পদ্ধতি, অর্জন, শিক্ষার্থীদের গাইড করার অভিজ্ঞতা বা এমন কিছু যা আপনাকে সেরা প্রার্থী করে তোলে তা লিখুন।',
    body: (
      <>
        <textarea
          className="teacher-field-textarea"
          placeholder={language === 'en' ? 'At least 20 characters' : 'কমপক্ষে ২০টি অক্ষরে শিক্ষক হিসেবে আপনার যোগ্যতা উপস্থাপন করে একটি পরিচিতি লিখুন...'}
          value={teacherApp.aboutYou}
          onChange={(e) => setTeacherApp(prev => ({ ...prev, aboutYou: e.target.value }))}
          rows={4}
        />
        <div className="char-counter">
          <span>{teacherApp.aboutYou.length}</span>/500
        </div>
      </>
    )
  });

  const en = language === 'en';
  const summaryItems = [
    { id: 'checkScript', label: en ? 'Grading scripts' : 'খাতা মূল্যায়ন', on: teacherApp.checkScript, details: teacherApp.checkScriptDetails },
    ...(!onlyIelts ? [
      { id: 'createQuestionBank', label: en ? 'Writing questions' : 'প্রশ্ন ব্যাংক তৈরি', on: teacherApp.createQuestionBank, subjects: teacherApp.createQuestionBankSubjects },
      { id: 'manageContest', label: en ? 'Running contests' : 'প্রতিযোগিতা পরিচালনা', on: teacherApp.manageContest, details: teacherApp.manageContestDetails },
    ] : []),
    ...(guidesIelts ? [
      { id: 'takeIeltsSpeaking', label: en ? 'IELTS speaking tests' : 'আইইএলটিএস স্পিকিং পরীক্ষা', on: teacherApp.takeIeltsSpeaking, details: teacherApp.takeIeltsSpeakingDetails },
      { id: 'createIeltsQSet', label: en ? 'IELTS question sets' : 'আইইএলটিএস প্রশ্ন ও সমাধান', on: teacherApp.createIeltsQSet, details: teacherApp.createIeltsQSetDetails },
    ] : []),
  ];

  const nextSteps = [
    { to: '/upload-question', icon: LuUpload, title: en ? 'Upload a question' : 'প্রশ্ন আপলোড করুন', desc: en ? 'Add MCQ, written and creative questions to the bank' : 'প্রশ্ন ব্যাংকে MCQ, লিখিত ও সৃজনশীল প্রশ্ন যোগ করুন' },
    { to: '/make-contest-question', icon: LuTrophy, title: en ? 'Create a contest' : 'কনটেস্ট তৈরি করুন', desc: en ? 'Schedule a timed contest for your students' : 'শিক্ষার্থীদের জন্য সময়ভিত্তিক কনটেস্ট দিন' },
    { to: '/cheating-verify', icon: LuShieldCheck, title: en ? 'Review proctoring flags' : 'প্রক্টরিং ফ্ল্যাগ দেখুন', desc: en ? 'Confirm or dismiss what the proctor flagged' : 'প্রক্টর যা চিহ্নিত করেছে তা যাচাই করুন' },
  ];

  const statusBadge = teacherAppFetchLoading ? null
    : teacherAppStatus === 'pending' ? <span className="tp-badge tp-badge--warn">{en ? 'Under review' : 'পর্যালোচনাধীন'}</span>
      : teacherAppStatus === 'approved' ? <span className="tp-badge tp-badge--good">{en ? 'Verified teacher' : 'ভেরিফাইড শিক্ষক'}</span>
        : teacherAppStatus === 'rejected' ? <span className="tp-badge tp-badge--bad">{en ? 'Not approved' : 'অনুমোদিত হয়নি'}</span>
          : null;

  return (
    <div className="dashboard-container">
      <Sidebar activeTab="teacher" user={user} />

      <main className="dashboard-main">
        <div className="tp-page">
          <div className="tp-page__inner">
            <header className="tp-head">
              <div className="tp-head__copy">
                <h1 className="tp-head__title">{t('teacher.title')}</h1>
                <p className="tp-head__sub">{t('teacher.subtitle')}</p>
              </div>
              {statusBadge}
            </header>

            {teacherAppFetchLoading ? (
              <div className="tp-teach__grid" aria-busy="true" aria-label={en ? 'Loading your application' : 'আবেদন লোড হচ্ছে'}>
                {[1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="tp-card tp-teach__skeleton">
                    <span className="tp-skeleton tp-teach__sk-title" />
                    <span className="tp-skeleton tp-teach__sk-line" />
                  </div>
                ))}
              </div>
            ) : teacherAppStatus === 'pending' ? (
              <section className="tp-card tp-card--mark tp-teach__status" aria-labelledby="teach-status-title">
                <div className="tp-teach__status-head">
                  <span className="tp-empty__icon"><LuClock size={18} aria-hidden="true" /></span>
                  <div>
                    <h2 className="tp-card__title" id="teach-status-title">{t('teacher.status.pending')}</h2>
                    <p className="tp-card__sub">{t('teacher.status.pending.desc')}</p>
                  </div>
                </div>

                <h3 className="tp-section-title">{en ? 'What you sent' : 'আপনার জমা দেওয়া তথ্য'}</h3>
                <dl className="tp-teach__summary">
                  {summaryItems.map((item) => (
                    <div key={item.id} className="tp-teach__summary-row">
                      <dt>{item.label}</dt>
                      <dd>
                        <span className={`tp-badge${item.on ? ' tp-badge--good' : ''}`}>
                          {item.on ? (en ? 'Yes' : 'হ্যাঁ') : (en ? 'No' : 'না')}
                        </span>
                        {item.on && item.subjects?.length ? (
                          <span className="tp-teach__subjects">
                            {item.subjects.map((subject) => (
                              <span key={subject} className="tp-badge tp-badge--plain">{subject}</span>
                            ))}
                          </span>
                        ) : null}
                        {item.on && item.details ? <p>{item.details}</p> : null}
                      </dd>
                    </div>
                  ))}
                  <div className="tp-teach__summary-row">
                    <dt>{en ? 'About you' : 'আপনার সম্পর্কে'}</dt>
                    <dd><p>{teacherApp.aboutYou}</p></dd>
                  </div>
                </dl>

                <div className="tp-teach__actions">
                  <button type="button" className="tp-btn tp-btn--secondary" onClick={() => setTeacherAppStatus(null)}>
                    {t('teacher.reapply')}
                  </button>
                </div>
              </section>
            ) : teacherAppStatus === 'approved' ? (
              <section className="tp-card tp-teach__status" aria-labelledby="teach-status-title">
                <div className="tp-teach__status-head">
                  <span className="tp-empty__icon tp-teach__ok"><LuShieldCheck size={18} aria-hidden="true" /></span>
                  <div>
                    <h2 className="tp-card__title" id="teach-status-title">{t('teacher.status.approved')}</h2>
                    <p className="tp-card__sub">{t('teacher.status.approved.desc')}</p>
                  </div>
                </div>

                <ul className="tp-teach__next">
                  {nextSteps.map(({ to, icon: Icon, title, desc }) => (
                    <li key={to}>
                      <Link to={to} className="tp-teach__next-link">
                        <span className="tp-teach__next-icon"><Icon size={18} aria-hidden="true" /></span>
                        <span className="tp-teach__next-copy">
                          <span className="tp-teach__next-title">{title}</span>
                          <span className="tp-meta">{desc}</span>
                        </span>
                        <LuArrowRight size={16} aria-hidden="true" className="tp-teach__next-arrow" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <form onSubmit={handleTeacherSubmit} className="tp-teach__form">
                {teacherAppStatus === 'rejected' && (
                  <div className="tp-notice tp-notice--bad" role="status">
                    <LuCircleAlert size={18} aria-hidden="true" />
                    <span>
                      <strong>{t('teacher.status.rejected')}.</strong> {t('teacher.status.rejected.desc')}
                    </span>
                  </div>
                )}

                <div className="tp-teach__grid">
                  {cardSections.map((section, sectionIdx) => {
                    const numberLabel = en ? `${sectionIdx + 1}. ` : `${toBnNum(sectionIdx + 1)}. `;
                    const titleText = en ? section.titleEn : section.titleBn;
                    const descText = en ? section.descEn : section.descBn;
                    const titleId = `teach-${section.id}-title`;
                    const descId = `teach-${section.id}-desc`;
                    const isToggle = section.type === 'toggle';
                    const isOpen = !isToggle || section.checked;

                    return (
                      <section
                        key={section.id}
                        className={`tp-card tp-teach__question${isToggle && section.checked ? ' is-on' : ''}`}
                        aria-labelledby={titleId}
                      >
                        <div className="tp-teach__question-head">
                          <div>
                            <h2 className="tp-teach__question-title" id={titleId}>{numberLabel}{titleText}</h2>
                            <p className="tp-card__sub" id={descId}>{descText}</p>
                          </div>
                          {isToggle ? (
                            <label className="tp-switch">
                              <input
                                type="checkbox"
                                role="switch"
                                checked={section.checked}
                                onChange={(e) => section.onChange(e.target.checked)}
                                aria-labelledby={titleId}
                                aria-describedby={descId}
                              />
                              <span className="tp-switch__track" aria-hidden="true" />
                            </label>
                          ) : null}
                        </div>

                        <div className={`tp-expand${isOpen ? ' is-open' : ''}`} inert={!isOpen}>
                          <div className="tp-expand__inner">
                            <div className="tp-teach__body">{section.body}</div>
                          </div>
                        </div>
                      </section>
                    );
                  })}
                </div>

                <div className="tp-teach__submit">
                  {teacherAppMsg.text && (
                    <p role="status" className={teacherAppMsg.type === 'error' ? 'tp-error' : 'tp-help'}>
                      {teacherAppMsg.text}
                    </p>
                  )}
                  <button type="submit" disabled={teacherAppLoading} className="tp-btn tp-btn--primary">
                    {teacherAppLoading ? t('teacher.submitting') : t('teacher.submit')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
