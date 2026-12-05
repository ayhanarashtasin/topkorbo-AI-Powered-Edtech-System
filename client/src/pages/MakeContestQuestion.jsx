import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage';
import { LuGraduationCap, LuFlaskConical, LuBriefcase, LuCalendarDays, LuChartColumn, LuCircleCheck, LuClock, LuSettings, LuLayers, LuFileText, LuLibrary, LuSquarePen, LuChevronsUpDown, LuArrowLeft, LuPlus, LuEye, LuPencil, LuTrash2, LuX } from 'react-icons/lu';
import Sidebar from '../components/layout/Sidebar';
import ModalDialog from '../components/common/ModalDialog';
import ConfirmDialog from '../components/common/ConfirmDialog';
import toast from 'react-hot-toast';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import './MakeContestQuestion.css';
import { flushSync } from 'react-dom';
import { useFieldErrors } from '../hooks/useFieldErrors';
import { focusInvalidField } from '../utils/focusInvalidField';
import FieldError from '../components/common/FieldError';

function renderLatex(text) {
  if (!text || !text.trim()) return '';
  try {
    const rendered = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
      return katex.renderToString(math.trim(), { displayMode: true, throwOnError: false });
    }).replace(/\$(.*?)\$/g, (_, math) => {
      return katex.renderToString(math.trim(), { displayMode: false, throwOnError: false });
    });
    return rendered;
  } catch {
    return text;
  }
}


// ─── HSC Subject Data ────────────────────────────────────────────────────────
const HSC_SUBJECTS = [
  { id: 'Physics', labelEn: 'Physics', labelBn: 'পদার্থবিজ্ঞান' },
  { id: 'Chemistry', labelEn: 'Chemistry', labelBn: 'রসায়ন' },
  { id: 'Higher Math', labelEn: 'Higher Math', labelBn: 'উচ্চতর গণিত' },
  { id: 'Biology', labelEn: 'Biology', labelBn: 'জীববিজ্ঞান' },
  { id: 'ICT', labelEn: 'ICT', labelBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' },
  { id: 'English', labelEn: 'English', labelBn: 'ইংরেজি' },
  { id: 'Bangla', labelEn: 'Bangla', labelBn: 'বাংলা' },
];

// ─── Admission Sub-options ───────────────────────────────────────────────────
const ADMISSION_OPTIONS = [
  { id: 'medical', labelEn: 'Medical', labelBn: 'মেডিকেল', icon: LuBriefcase },
  { id: 'varsity', labelEn: 'University', labelBn: 'বিশ্ববিদ্যালয়', icon: LuLibrary },
  { id: 'engineering', labelEn: 'Engineering', labelBn: 'ইঞ্জিনিয়ারিং', icon: LuSettings },
];

const VARSITY_OPTIONS = [
  {
    id: 'science',
    labelEn: 'Science',
    labelBn: 'বিজ্ঞান',
    icon: LuFlaskConical
  },
  {
    id: 'commerce',
    labelEn: 'Commerce',
    labelBn: 'ব্যবসায় শিক্ষা',
    icon: LuChartColumn
  },
  {
    id: 'arts',
    labelEn: 'Humanities',
    labelBn: 'মানবিক',
    icon: LuSquarePen
  },
  {
    id: 'iba',
    labelEn: 'IBA',
    labelBn: 'IBA',
    icon: LuBriefcase
  }
];

// ─── Timezone Data ───────────────────────────────────────────────────────────
const TIMEZONES = [
  { id: 'Asia/Dhaka', label: 'Bangladesh (BST)', labelBn: 'বাংলাদেশ (BST)', offset: '+06:00' },
  { id: 'Asia/Kolkata', label: 'India (IST)', labelBn: 'ভারত (IST)', offset: '+05:30' },
  { id: 'Asia/Dubai', label: 'Dubai (GST)', labelBn: 'দুবাই (GST)', offset: '+04:00' },
  { id: 'Europe/London', label: 'London (GMT/BST)', labelBn: 'লন্ডন (GMT/BST)', offset: '+00:00' },
  { id: 'America/New_York', label: 'New York (EST)', labelBn: 'নিউ ইয়র্ক (EST)', offset: '-05:00' },
  { id: 'Asia/Tokyo', label: 'Tokyo (JST)', labelBn: 'টোকিও (JST)', offset: '+09:00' },
  { id: 'Asia/Singapore', label: 'Singapore (SGT)', labelBn: 'সিঙ্গাপুর (SGT)', offset: '+08:00' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST)', labelBn: 'সিডনি (AEST)', offset: '+10:00' },
];

const TZ_OFFSETS = {
  'Asia/Dhaka': '+06:00',
  'Asia/Kolkata': '+05:30',
  'Asia/Dubai': '+04:00',
  'Europe/London': '+00:00',
  'America/New_York': '-05:00',
  'Asia/Tokyo': '+09:00',
  'Asia/Singapore': '+08:00',
  'Australia/Sydney': '+10:00'
};

export default function MakeContestQuestion() {
  const { language } = useLanguage();
  const navigate = useNavigate();

  const [user, setUser] = useState({
    name: localStorage.getItem('topkorbo_name') || '',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student'
  });

  // ── View Mode: 'list' (default) or 'create' ──
  const [viewMode, setViewMode] = useState('list');
  const [myContests, setMyContests] = useState([]);
  const [loadingContests, setLoadingContests] = useState(false);
  const [selectedContestForView, setSelectedContestForView] = useState(null);
  const [showQuestionsModal, setShowQuestionsModal] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deletingContest, setDeletingContest] = useState(false);
  const [fetchingQuestionsContestId, setFetchingQuestionsContestId] = useState('');

  // ── Form State ──
  const [contestName, setContestName] = useState(() => sessionStorage.getItem('cc_contestName') || '');
  const [contestDate, setContestDate] = useState(() => sessionStorage.getItem('cc_contestDate') || '');
  const [durationHours, setDurationHours] = useState(() => sessionStorage.getItem('cc_durationHours') || '1');
  const [durationMinutes, setDurationMinutes] = useState(() => sessionStorage.getItem('cc_durationMinutes') || '0');
  const [startHour, setStartHour] = useState(() => sessionStorage.getItem('cc_startHour') || '10');
  const [startMinute, setStartMinute] = useState(() => sessionStorage.getItem('cc_startMinute') || '00');
  const [startPeriod, setStartPeriod] = useState(() => sessionStorage.getItem('cc_startPeriod') || 'AM');
  const [timezone, setTimezone] = useState(() => sessionStorage.getItem('cc_timezone') || 'Asia/Dhaka');
  const [level, setLevel] = useState(() => sessionStorage.getItem('cc_level') || '');
  const [selectedSubjects, setSelectedSubjects] = useState(() => {
    const saved = sessionStorage.getItem('cc_selectedSubjects');
    return saved ? JSON.parse(saved) : [];
  });
  const [selectedAdmission, setSelectedAdmission] = useState(() => sessionStorage.getItem('cc_selectedAdmission') || '');
  const [varsitySubtype, setVarsitySubtype] = useState(() => sessionStorage.getItem('cc_varsitySubtype') || '');
  const [questionType, setQuestionType] = useState(() => sessionStorage.getItem('cc_questionType') || 'mcq');

  // ── Persist form state to sessionStorage ──
  useEffect(() => { sessionStorage.setItem('cc_contestName', contestName); }, [contestName]);
  useEffect(() => { sessionStorage.setItem('cc_contestDate', contestDate); }, [contestDate]);
  useEffect(() => { sessionStorage.setItem('cc_durationHours', durationHours); }, [durationHours]);
  useEffect(() => { sessionStorage.setItem('cc_durationMinutes', durationMinutes); }, [durationMinutes]);
  useEffect(() => { sessionStorage.setItem('cc_startHour', startHour); }, [startHour]);
  useEffect(() => { sessionStorage.setItem('cc_startMinute', startMinute); }, [startMinute]);
  useEffect(() => { sessionStorage.setItem('cc_startPeriod', startPeriod); }, [startPeriod]);
  useEffect(() => { sessionStorage.setItem('cc_timezone', timezone); }, [timezone]);
  useEffect(() => { sessionStorage.setItem('cc_level', level); }, [level]);
  useEffect(() => { sessionStorage.setItem('cc_selectedSubjects', JSON.stringify(selectedSubjects)); }, [selectedSubjects]);
  useEffect(() => { sessionStorage.setItem('cc_selectedAdmission', selectedAdmission); }, [selectedAdmission]);
  useEffect(() => { sessionStorage.setItem('cc_varsitySubtype', varsitySubtype); }, [varsitySubtype]);
  useEffect(() => { sessionStorage.setItem('cc_questionType', questionType); }, [questionType]);

  // Keep `questionType` valid when level context changes
  useEffect(() => {
    let validIds;
    if (level === 'hsc') {
      validIds = ['mcq', 'cq', 'both'];
    } else if (level === 'admission' && selectedAdmission === 'medical') {
      validIds = ['mcq'];
    } else if (level === 'admission' && (selectedAdmission === 'varsity' || selectedAdmission === 'engineering')) {
      validIds = ['mcq', 'written', 'both'];
    } else {
      validIds = ['mcq'];
    }
    if (!validIds.includes(questionType)) {
      setQuestionType(validIds[0]);
    }
  }, [level, selectedAdmission]);

  const activeTab = 'make-contest-question';

  // ── Auth Guard & fetch user ──
  useEffect(() => {
    const token = localStorage.getItem('topkorbo_token');
    if (!token) { navigate('/'); return; }

    const fetchUserData = async () => {
      try {
        const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
        const res = await fetch(`${API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const resData = await res.json();
          const data = resData.data || {};
          setUser({
            name: data.name || '',
            avatar: data.avatar || '',
            email: data.email || '',
            role: data.role || 'student'
          });
          localStorage.setItem('topkorbo_name', data.name || '');
          localStorage.setItem('topkorbo_avatar', data.avatar || '');
          localStorage.setItem('topkorbo_email', data.email || '');
          localStorage.setItem('topkorbo_role', data.role || 'student');
          if (data.role !== 'teacher') navigate('/dashboard');
        }
      } catch (err) {
        console.error('Failed to fetch user data:', err);
      }
    };
    fetchUserData();
  }, [navigate]);

  // ── Fetch teacher's contests ──
  const fetchMyContests = async () => {
    setLoadingContests(true);
    try {
      const token = localStorage.getItem('topkorbo_token');
      const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const res = await fetch(`${API_BASE}/contests/mine`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const resData = await res.json();
        if (resData.success && resData.data) {
          setMyContests(resData.data);
        }
      }
    } catch (err) {
      console.error('Error fetching teacher contests:', err);
    } finally {
      setLoadingContests(false);
    }
  };

  useEffect(() => {
    if (user.role === 'teacher') {
      fetchMyContests();
    }
  }, [user.role]);

  // ── Action Handlers ──

  const handleDeleteContest = async (contestId) => {
    setDeletingContest(true);
    try {
      const token = localStorage.getItem('topkorbo_token');
      const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const res = await fetch(`${API_BASE}/contests/${contestId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const resData = await res.json();
        if (resData.success) {
          toast.success(language === 'en' ? 'Contest deleted successfully' : 'কনটেস্টটি সফলভাবে মুছে ফেলা হয়েছে');
          fetchMyContests();
        } else {
          toast.error(resData.message || (language === 'en' ? 'Failed to delete contest' : 'কনটেস্ট মুছতে ব্যর্থ হয়েছে'));
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.message || (language === 'en' ? 'Failed to delete contest' : 'কনটেস্ট মুছতে ব্যর্থ হয়েছে'));
      }
    } catch (err) {
      console.error('Error deleting contest:', err);
      toast.error(language === 'en' ? 'Network error occurred' : 'নেটওয়ার্ক ত্রুটি ঘটেছে');
    } finally {
      setDeletingContest(false);
      setPendingDelete(null);
    }
  };

  const hasDraft = () => {
    return !!(
      sessionStorage.getItem('cc_contestName') ||
      sessionStorage.getItem('cc_level') ||
      sessionStorage.getItem('cc_confirmedQuestions') ||
      sessionStorage.getItem('cc_qbank_selectedQuestionIds')
    );
  };

  const handleCreateNewClick = () => {
    // Clear storage for fresh contest creation
    const keysToClear = [
      'cc_contestName',
      'cc_contestDate',
      'cc_durationHours',
      'cc_durationMinutes',
      'cc_startHour',
      'cc_startMinute',
      'cc_startPeriod',
      'cc_timezone',
      'cc_level',
      'cc_selectedSubjects',
      'cc_selectedAdmission',
      'cc_varsitySubtype',
      'cc_questionType',
      'cc_contestData',
      'cc_qbankSelections',
      'cc_confirmedQuestions',
      'cc_qbank_step',
      'cc_qbank_selectedSubjectIds',
      'cc_qbank_selectedChapters',
      'cc_qbank_topicsMap',
      'cc_qbank_selectedTopics',
      'cc_qbank_selectedQuestionIds',
      'cc_qbankQuestions',
      'cc_isEditing',
      'cc_editingContestId'
    ];
    keysToClear.forEach(key => sessionStorage.removeItem(key));

    setContestName('');
    setContestDate('');
    setDurationHours('1');
    setDurationMinutes('0');
    setStartHour('10');
    setStartMinute('00');
    setStartPeriod('AM');
    setTimezone('Asia/Dhaka');
    setLevel('');
    setSelectedSubjects([]);
    setSelectedAdmission('');
    setVarsitySubtype('');
    setQuestionType('mcq');

    setViewMode('create');
  };

  const handleEditQuestions = async (contestId) => {
    setFetchingQuestionsContestId(contestId);
    try {
      const token = localStorage.getItem('topkorbo_token');
      const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const response = await fetch(`${API_BASE}/contests/${contestId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const resData = await response.json();
      if (resData.success && resData.data) {
        const contest = resData.data;

        // Set all details in state
        setContestName(contest.name);
        setContestDate(contest.date);
        setDurationHours(String(contest.duration.hours));
        setDurationMinutes(String(contest.duration.minutes));
        setStartHour(String(contest.startTime.hour));
        setStartMinute(String(contest.startTime.minute).padStart(2, '0'));
        setStartPeriod(contest.startTime.period);
        setTimezone(contest.startTime.timezone);
        setLevel(contest.level);
        setSelectedSubjects(contest.subjects || []);
        setSelectedAdmission(contest.admissionType || '');
        setVarsitySubtype(contest.admissionSubtype || '');
        setQuestionType(contest.questionType);

        // Put detailed fields into sessionStorage
        const contestData = {
          name: contest.name,
          date: contest.date,
          duration: contest.duration,
          startTime: contest.startTime,
          level: contest.level,
          subjects: contest.subjects,
          admissionType: contest.admissionType,
          admissionSubtype: contest.admissionSubtype,
          questionType: contest.questionType
        };

        sessionStorage.setItem('cc_contestName', contest.name);
        sessionStorage.setItem('cc_contestDate', contest.date);
        sessionStorage.setItem('cc_durationHours', String(contest.duration.hours));
        sessionStorage.setItem('cc_durationMinutes', String(contest.duration.minutes));
        sessionStorage.setItem('cc_startHour', String(contest.startTime.hour));
        sessionStorage.setItem('cc_startMinute', String(contest.startTime.minute).padStart(2, '0'));
        sessionStorage.setItem('cc_startPeriod', contest.startTime.period);
        sessionStorage.setItem('cc_timezone', contest.startTime.timezone);
        sessionStorage.setItem('cc_level', contest.level);
        sessionStorage.setItem('cc_selectedSubjects', JSON.stringify(contest.subjects || []));
        sessionStorage.setItem('cc_selectedAdmission', contest.admissionType || '');
        sessionStorage.setItem('cc_varsitySubtype', contest.admissionSubtype || '');
        sessionStorage.setItem('cc_questionType', contest.questionType);

        sessionStorage.setItem('cc_contestData', JSON.stringify(contestData));
        sessionStorage.setItem('cc_confirmedQuestions', JSON.stringify(contest.questions || []));
        sessionStorage.setItem('cc_qbankSelections', JSON.stringify(contest.qbankSelections || null));
        sessionStorage.setItem('cc_isEditing', 'true');
        sessionStorage.setItem('cc_editingContestId', contest._id);

        // Clear sub-page storage keys
        [
          'cc_qbank_step',
          'cc_qbank_selectedSubjectIds',
          'cc_qbank_selectedChapters',
          'cc_qbank_topicsMap',
          'cc_qbank_selectedTopics',
          'cc_qbank_selectedQuestionIds',
          'cc_qbankQuestions'
        ].forEach(k => sessionStorage.removeItem(k));

        // Go directly to questions editing step
        navigate('/make-contest-question/next-two');
      } else {
        toast.error(resData.message || 'Failed to load contest questions');
      }
    } catch (err) {
      console.error('Error fetching questions for edit:', err);
      toast.error('Network error loading contest details');
    } finally {
      setFetchingQuestionsContestId('');
    }
  };

  const handleViewQuestions = async (contestId) => {
    setFetchingQuestionsContestId(contestId);
    try {
      const token = localStorage.getItem('topkorbo_token');
      const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const response = await fetch(`${API_BASE}/contests/${contestId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const resData = await response.json();
      if (resData.success && resData.data) {
        setSelectedContestForView(resData.data);
        setShowQuestionsModal(true);
      } else {
        toast.error(resData.message || 'Failed to load questions');
      }
    } catch (err) {
      console.error('Error viewing questions:', err);
      toast.error('Network error loading questions');
    } finally {
      setFetchingQuestionsContestId('');
    }
  };

  // ── Helper: determine if contest ended ──
  const isContestEnded = (c) => {
    const nowTime = new Date().getTime();
    const tz = c.startTime?.timezone || 'Asia/Dhaka';
    const offset = TZ_OFFSETS[tz] || '+06:00';
    let hour = c.startTime?.hour || 12;
    const minute = c.startTime?.minute || 0;
    const period = c.startTime?.period || 'AM';

    if (period === 'PM' && hour < 12) hour += 12;
    if (period === 'AM' && hour === 12) hour = 0;

    const pad = (num) => String(num).padStart(2, '0');
    const startMs = new Date(`${c.date}T${pad(hour)}:${pad(minute)}:00${offset}`).getTime();
    const durationHours = c.duration?.hours || 0;
    const durationMinutes = c.duration?.minutes || 0;
    const endMs = startMs + (durationHours * 60 * 60 * 1000) + (durationMinutes * 60 * 1000);

    return nowTime > endMs;
  };

  // ── Subject Toggle (max 2) ──
  const toggleSubject = (subjectId) => {
    setSelectedSubjects(prev => {
      if (prev.includes(subjectId)) {
        return prev.filter(s => s !== subjectId);
      }
      return [...prev, subjectId];
    });
  };

  // ── Level Change Handler ──
  const handleLevelChange = (newLevel) => {
    setLevel(newLevel);
    setSelectedSubjects([]);
    setSelectedAdmission('');
    setVarsitySubtype('');
  };

  // ── Proceed to Next Page ──
  // What fails the details checks right now; drives the messages under each field
  const detailsInvalid = {
    name: !contestName.trim(),
    date: !contestDate,
    level: !level,
    subjects: level === 'hsc' && selectedSubjects.length === 0,
    admission: level === 'admission' && !selectedAdmission,
    varsity: level === 'admission' && selectedAdmission === 'varsity' && !varsitySubtype,
    questionType: !questionType,
  };
  const detailErrors = useFieldErrors(detailsInvalid, 'cc');

  const handleProceedToQuestions = () => {
    const isEnglish = language === 'en';

    // Validation: every field at once, each message under its field; focus the first
    const messages = {
      name: isEnglish ? 'Enter a contest name' : 'কনটেস্টের নাম লিখুন',
      date: isEnglish ? 'Choose a date' : 'কনটেস্টের তারিখ নির্বাচন করুন',
      level: isEnglish ? 'Choose HSC or Admission' : 'লেভেল নির্বাচন করুন (HSC অথবা এডমিশন)',
      subjects: isEnglish ? 'Choose at least one subject' : 'কমপক্ষে একটি বিষয় নির্বাচন করুন',
      admission: isEnglish ? 'Choose an admission test' : 'এডমিশনের ধরন নির্বাচন করুন',
      varsity: isEnglish ? 'Choose a unit' : 'ভার্সিটি ইউনিট নির্বাচন করুন',
      questionType: isEnglish ? 'Choose a question type' : 'প্রশ্নের ধরন নির্বাচন করুন',
    };
    const errors = Object.fromEntries(Object.entries(messages).filter(([key]) => detailsInvalid[key]));
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      flushSync(() => detailErrors.setErrors(errors));
      toast.error(errors[firstError]);
      focusInvalidField({
        name: 'contest-name',
        date: 'contest-date',
        level: document.querySelector('.cc-level-chips button'),
        subjects: document.querySelector('.cc-subject-grid button'),
        admission: document.querySelector('.cc-admission-chips button'),
        varsity: document.querySelector('.cc-varsity-chips button'),
        questionType: document.querySelector('.cc-qtype-chips button'),
      }[firstError]);
      return;
    }
    detailErrors.setErrors({});

    const contestData = {
      name: contestName.trim(),
      date: contestDate,
      duration: {
        hours: parseInt(durationHours),
        minutes: parseInt(durationMinutes)
      },
      startTime: {
        hour: parseInt(startHour),
        minute: parseInt(startMinute),
        period: startPeriod,
        timezone
      },
      level,
      ...(level === 'hsc' ? { subjects: selectedSubjects } : {}),
      ...(level === 'admission' ? { admissionType: selectedAdmission } : {}),
      ...(level === 'admission' && selectedAdmission === 'varsity' ? { admissionSubtype: varsitySubtype } : {}),
      questionType
    };

    sessionStorage.setItem('cc_contestData', JSON.stringify(contestData));

    navigate('/make-contest-question/next-two', { state: { contestData } });
  };

  const today = new Date().toISOString().split('T')[0];

  let questionTypeOptions;
  if (level === 'hsc') {
    questionTypeOptions = [
      { id: 'mcq', labelEn: 'MCQ (Multiple Choice)', labelBn: 'MCQ (বহুনির্বাচনী)', shortLabel: 'MCQ', shortLabelBn: 'MCQ', icon: LuChevronsUpDown },
      { id: 'cq', labelEn: 'CQ (Creative Question)', labelBn: 'CQ (সৃজনশীল)', shortLabel: 'CQ', shortLabelBn: 'CQ', icon: LuFileText },
      { id: 'both', labelEn: 'Both MCQ and CQ', labelBn: 'MCQ এবং CQ উভয়ই', shortLabel: 'MCQ & CQ', shortLabelBn: 'MCQ & CQ', icon: LuLayers }
    ];
  } else if (level === 'admission' && selectedAdmission === 'medical') {
    questionTypeOptions = [
      { id: 'mcq', labelEn: 'MCQ (Multiple Choice)', labelBn: 'MCQ (বহুনির্বাচনী)', shortLabel: 'MCQ', shortLabelBn: 'MCQ', icon: LuChevronsUpDown }
    ];
  } else if (level === 'admission' && (selectedAdmission === 'varsity' || selectedAdmission === 'engineering')) {
    questionTypeOptions = [
      { id: 'mcq', labelEn: 'MCQ (Multiple Choice)', labelBn: 'MCQ (বহুনির্বাচনী)', shortLabel: 'MCQ', shortLabelBn: 'MCQ', icon: LuChevronsUpDown },
      { id: 'written', labelEn: 'Written', labelBn: 'লিখিত', shortLabel: 'Written', shortLabelBn: 'Written', icon: LuSquarePen },
      { id: 'both', labelEn: 'MCQ & Written', labelBn: 'MCQ এবং লিখিত', shortLabel: 'MCQ & Written', shortLabelBn: 'MCQ & Written', icon: LuLayers }
    ];
  } else {
    questionTypeOptions = [
      { id: 'mcq', labelEn: 'MCQ (Multiple Choice)', labelBn: 'MCQ (বহুনির্বাচনী)', shortLabel: 'MCQ', shortLabelBn: 'MCQ', icon: LuChevronsUpDown }
    ];
  }

  // ── Formatters ──
  const getFormatLabel = (qtype) => {
    const type = String(qtype || '').toLowerCase();
    if (type === 'mcq') return 'MCQ';
    if (type === 'cq') return 'CQ';
    if (type === 'written') return language === 'en' ? 'Written' : 'লিখিত';
    return language === 'en' ? 'MCQ and CQ or written' : 'MCQ এবং CQ/লিখিত';
  };

  const formatDate = (dateStr) => {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString(language === 'en' ? 'en-US' : 'bn-BD', {
        year: 'numeric', month: 'short', day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const formatTime = (startTime) => {
    if (!startTime) return '';
    return `${startTime.hour}:${String(startTime.minute).padStart(2, '0')} ${startTime.period}`;
  };

  const handleResumeDraft = () => {
    setContestName(sessionStorage.getItem('cc_contestName') || '');
    setContestDate(sessionStorage.getItem('cc_contestDate') || '');
    setDurationHours(sessionStorage.getItem('cc_durationHours') || '1');
    setDurationMinutes(sessionStorage.getItem('cc_durationMinutes') || '0');
    setStartHour(sessionStorage.getItem('cc_startHour') || '10');
    setStartMinute(sessionStorage.getItem('cc_startMinute') || '00');
    setStartPeriod(sessionStorage.getItem('cc_startPeriod') || 'AM');
    setTimezone(sessionStorage.getItem('cc_timezone') || 'Asia/Dhaka');
    setLevel(sessionStorage.getItem('cc_level') || '');
    const savedSubjects = sessionStorage.getItem('cc_selectedSubjects');
    setSelectedSubjects(savedSubjects ? JSON.parse(savedSubjects) : []);
    setSelectedAdmission(sessionStorage.getItem('cc_selectedAdmission') || '');
    setVarsitySubtype(sessionStorage.getItem('cc_varsitySubtype') || '');
    setQuestionType(sessionStorage.getItem('cc_questionType') || 'mcq');
    setViewMode('create');
  };

  const formatDuration = (duration = {}) => {
    const hours = Number(duration.hours) || 0;
    const minutes = Number(duration.minutes) || 0;
    if (language !== 'en') return `${hours}h ${minutes}m`;
    return [hours ? `${hours} hr` : '', minutes ? `${minutes} min` : ''].filter(Boolean).join(' ') || '0 min';
  };

  // ── Render ──

  return (
    <div className="cc-page">
      <Sidebar activeTab={activeTab} user={user} />

      <main className="cc-page__content">

        {/* ════════════════════ VIEW MODE: LIST ════════════════════ */}
        {viewMode === 'list' && (
          <div className="cc-page-fade">
            <header className="tp-head">
              <div className="tp-head__copy">
                <h1 className="tp-head__title">{language === 'en' ? 'Contests' : 'কনটেস্টসমূহ'}</h1>
                <p className="tp-head__sub">
                  {language === 'en'
                    ? 'Contests you created. Edit the questions until a contest starts, then review them.'
                    : 'আপনার তৈরি কনটেস্ট। শুরু হওয়ার আগ পর্যন্ত প্রশ্ন এডিট করা যাবে, পরে দেখা যাবে।'}
                </p>
              </div>
              <div className="tp-head__actions">
                {hasDraft() && (
                  <button type="button" className="tp-btn tp-btn--secondary" onClick={handleResumeDraft}>
                    <LuCircleCheck size={16} aria-hidden="true" />
                    {language === 'en' ? 'Resume draft' : 'ড্রাফট চালিয়ে যান'}
                  </button>
                )}
                <button type="button" className="tp-btn tp-btn--primary" onClick={handleCreateNewClick}>
                  <LuPlus size={16} aria-hidden="true" />
                  {language === 'en' ? 'Create contest' : 'কনটেস্ট তৈরি করুন'}
                </button>
              </div>
            </header>

            {loadingContests ? (
              <div className="tp-empty" role="status">
                <span className="tp-spinner" aria-hidden="true" />
                <p>{language === 'en' ? 'Loading contests…' : 'কনটেস্টসমূহ লোড হচ্ছে…'}</p>
              </div>
            ) : myContests.length === 0 ? (
              <div className="tp-empty">
                <span className="tp-empty__icon"><LuCalendarDays size={18} aria-hidden="true" /></span>
                <p className="tp-empty__title">{language === 'en' ? 'No contests yet' : 'এখনো কোনো কনটেস্ট নেই'}</p>
                <p>{language === 'en' ? 'Create one and it appears here with its date and questions' : 'একটি তৈরি করুন, তারিখ ও প্রশ্নসহ এখানে দেখাবে'}</p>
              </div>
            ) : (
              <div className="tp-table-wrap">
                  <table className="tp-table cc-contests">
                    <thead>
                      <tr>
                        <th>{language === 'en' ? 'Contest' : 'কনটেস্ট'}</th>
                        <th>{language === 'en' ? 'Level and format' : 'লেভেল ও ফরম্যাট'}</th>
                        <th>{language === 'en' ? 'Date' : 'তারিখ'}</th>
                        <th>{language === 'en' ? 'Duration' : 'সময়কাল'}</th>
                        <th>{language === 'en' ? 'Starts' : 'শুরুর সময়'}</th>
                        <th><span className="tp-sr-only">{language === 'en' ? 'Actions' : 'অ্যাকশন'}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {myContests.map((c) => {
                        const ended = isContestEnded(c);
                        return (
                          <tr key={c._id}>
                            <td className="tp-table__primary">
                              {c.name}
                              {ended ? <span className="tp-badge tp-badge--plain cc-contests__ended">{language === 'en' ? 'Ended' : 'শেষ'}</span> : null}
                            </td>
                            <td>
                              <span className="cc-contests__level">{String(c.level || '').toUpperCase()}</span>
                              <span className="tp-meta">{getFormatLabel(c.questionType)}</span>
                            </td>
                            <td>{formatDate(c.date)}</td>
                            <td>{formatDuration(c.duration)}</td>
                            <td>
                              {formatTime(c.startTime)}
                              {c.startTime?.timezone && c.startTime.timezone !== 'Asia/Dhaka' ? <span className="tp-meta"> {c.startTime.timezone}</span> : null}
                            </td>
                            <td>
                              <div className="cc-contests__actions">
                                {ended ? (
                                  <>
                                    <button
                                      type="button"
                                      className="tp-btn tp-btn--secondary tp-btn--sm"
                                      onClick={() => handleViewQuestions(c._id)}
                                      disabled={fetchingQuestionsContestId === c._id}
                                    >
                                      <LuEye size={14} />
                                      <span>
                                        {fetchingQuestionsContestId === c._id
                                          ? (language === 'en' ? 'Loading...' : 'লোড হচ্ছে...')
                                          : (language === 'en' ? 'View questions' : 'প্রশ্ন দেখুন')}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      className="tp-btn tp-btn--ghost tp-btn--sm tp-btn--icon"
                                      onClick={() => setPendingDelete({ id: c._id, name: c.name })}
                                      disabled={fetchingQuestionsContestId === c._id}
                                    aria-label={language === 'en' ? `Delete ${c.name}` : `${c.name} মুছুন`}
                                    title={language === 'en' ? 'Delete contest' : 'কনটেস্ট মুছুন'}
                                    >
                                      <LuTrash2 size={16} aria-hidden="true" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      className="tp-btn tp-btn--secondary tp-btn--sm"
                                      onClick={() => handleEditQuestions(c._id)}
                                      disabled={fetchingQuestionsContestId === c._id}
                                    >
                                      <LuPencil size={14} />
                                      <span>
                                        {fetchingQuestionsContestId === c._id
                                          ? (language === 'en' ? 'Loading...' : 'লোড হচ্ছে...')
                                          : (language === 'en' ? 'Edit questions' : 'প্রশ্ন এডিট করুন')}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      className="tp-btn tp-btn--ghost tp-btn--sm tp-btn--icon"
                                      onClick={() => setPendingDelete({ id: c._id, name: c.name })}
                                      disabled={fetchingQuestionsContestId === c._id}
                                    aria-label={language === 'en' ? `Delete ${c.name}` : `${c.name} মুছুন`}
                                    title={language === 'en' ? 'Delete contest' : 'কনটেস্ট মুছুন'}
                                    >
                                      <LuTrash2 size={16} aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
              </div>
            )}

          </div>
        )}

        {/* ════════════════════ VIEW MODE: CREATE FORM ════════════════════ */}
        {viewMode === 'create' && (
          <div className="cc-page-fade">
            <header className="tp-head">
              <div className="tp-head__copy">
                <div className="tp-head__nav">
                  <button type="button" className="tp-head__back" onClick={() => setViewMode('list')}>
                    <LuArrowLeft size={16} aria-hidden="true" />
                    {language === 'en' ? 'All contests' : 'সব কনটেস্ট'}
                  </button>
                  <p className="tp-head__eyebrow tp-head__eyebrow--step">
                    {language === 'en' ? 'Step 1 of 3 · Details' : 'ধাপ ১/৩ · বিবরণ'}
                  </p>
                </div>
                <h1 className="tp-head__title">{language === 'en' ? 'New contest' : 'নতুন কনটেস্ট'}</h1>
                <p className="tp-head__sub">
                  {language === 'en'
                    ? 'Set the date, the syllabus and the question type. You add the questions next.'
                    : 'তারিখ, সিলেবাস ও প্রশ্নের ধরন ঠিক করুন। পরের ধাপে প্রশ্ন যোগ করবেন।'}
                </p>
              </div>
            </header>

            <div className="cc-form">
              {/* ──────── 1. CONTEST BASICS ──────── */}
              <section className="cc-section cc-workflow-section" aria-labelledby="contest-basics-title">
                <div className="cc-section__header">
                  <h2 id="contest-basics-title" className="cc-section__title">
                    {language === 'en' ? '1. Basics' : '১. কনটেস্টের মৌলিক তথ্য'}
                  </h2>
                </div>

                <div className="cc-basics-grid">
                  <div className="cc-field-block">
                    <label className="cc-label cc-field-label" htmlFor="contest-name">
                      {language === 'en' ? 'Contest name' : 'কনটেস্টের নাম'}
                    </label>
                    <input
                      type="text"
                      id="contest-name" {...detailErrors.invalidProps('name')}
                      name="contestName"
                      autoComplete="off"
                      className="cc-input"
                      placeholder={language === 'en' ? 'HSC physics weekly: vectors' : 'যেমন: বিজ্ঞান অলিম্পিয়াড ২০২৬'}
                      value={contestName}
                      onChange={(e) => setContestName(e.target.value)}
                    />
                    <FieldError id={detailErrors.errorId('name')}>{detailErrors.message('name')}</FieldError>
                  </div>

                  <div className="cc-field-block">
                    <label className="cc-label cc-field-label" htmlFor="contest-date">
                      {language === 'en' ? 'Date' : 'কনটেস্টের তারিখ'}
                    </label>
                    <div className="cc-date-picker">
                      <input
                        type="date"
                        id="contest-date" {...detailErrors.invalidProps('date')}
                        name="contestDate"
                        autoComplete="off"
                        className="cc-input cc-input--date"
                        value={contestDate}
                        onChange={(e) => setContestDate(e.target.value)}
                        min={today}
                      />
                      {contestDate && (
                        <div className="cc-date-preview">
                          <LuCalendarDays size={16} aria-hidden="true" />
                          <span>{new Date(contestDate + 'T00:00:00').toLocaleDateString(language === 'en' ? 'en-US' : 'bn-BD', {
                            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
                          })}</span>
                        </div>
                      )}
                    </div>
                    <FieldError id={detailErrors.errorId('date')}>{detailErrors.message('date')}</FieldError>
                  </div>

                  <div className="cc-field-block">
                    <span className="cc-label cc-field-label" id="starting-time-label">
                      {language === 'en' ? 'Start time' : 'শুরুর সময়'}
                    </span>
                    <div className="cc-time-row" role="group" aria-labelledby="starting-time-label">
                      <div className="cc-time-group">
                        <label className="cc-label cc-label--subtle" htmlFor="start-hour">{language === 'en' ? 'Hour' : 'ঘণ্টা'}</label>
                        <select
                          id="start-hour"
                          name="startHour"
                          className="cc-select"
                          value={startHour}
                          onChange={(e) => setStartHour(e.target.value)}
                        >
                          {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
                            <option key={h} value={h}>{String(h).padStart(2, '0')}</option>
                          ))}
                        </select>
                      </div>
                      <span className="cc-time-colon" aria-hidden="true">:</span>
                      <div className="cc-time-group">
                        <label className="cc-label cc-label--subtle" htmlFor="start-min">{language === 'en' ? 'Minute' : 'মিনিট'}</label>
                        <select
                          id="start-min"
                          name="startMinute"
                          className="cc-select"
                          value={startMinute}
                          onChange={(e) => setStartMinute(e.target.value)}
                        >
                          {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(m => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                      <div className="cc-time-group">
                        <span className="cc-label cc-label--subtle">{language === 'en' ? 'Period' : 'পর্ব'}</span>
                        <div className="cc-period-toggle" role="group" aria-label={language === 'en' ? 'Period' : 'পর্ব'}>
                          <button
                            type="button"
                            className={`cc-period-btn ${startPeriod === 'AM' ? 'cc-period-btn--active' : ''}`}
                            aria-pressed={startPeriod === 'AM'}
                            onClick={() => setStartPeriod('AM')}
                          >
                            AM
                          </button>
                          <button
                            type="button"
                            className={`cc-period-btn ${startPeriod === 'PM' ? 'cc-period-btn--active' : ''}`}
                            aria-pressed={startPeriod === 'PM'}
                            onClick={() => setStartPeriod('PM')}
                          >
                            PM
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="cc-field-block">
                    <span className="cc-label cc-field-label" id="duration-label">
                      {language === 'en' ? 'Duration' : 'সময়কাল'}
                    </span>
                    <div className="cc-duration-row" role="group" aria-labelledby="duration-label">
                      <div className="cc-duration-group">
                        <label className="cc-label cc-label--subtle" htmlFor="dur-hours">{language === 'en' ? 'Hours' : 'ঘণ্টা'}</label>
                        <select
                          id="dur-hours"
                          name="durationHours"
                          className="cc-select"
                          value={durationHours}
                          onChange={(e) => setDurationHours(e.target.value)}
                        >
                          {[0, 1, 2, 3, 4, 5, 6].map(h => (
                            <option key={h} value={h}>{h} {language === 'en' ? 'hr' : 'ঘণ্টা'}</option>
                          ))}
                        </select>
                      </div>
                      <span className="cc-duration-colon" aria-hidden="true">:</span>
                      <div className="cc-duration-group">
                        <label className="cc-label cc-label--subtle" htmlFor="dur-mins">{language === 'en' ? 'Minutes' : 'মিনিট'}</label>
                        <select
                          id="dur-mins"
                          name="durationMinutes"
                          className="cc-select"
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(e.target.value)}
                        >
                          {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(m => (
                            <option key={m} value={m}>{String(m).padStart(2, '0')} {language === 'en' ? 'min' : 'মিনিট'}</option>
                          ))}
                        </select>
                      </div>
                      <div className="cc-duration-preview" aria-live="polite">
                        <LuClock size={16} aria-hidden="true" />
                        <span>{durationHours}h {String(durationMinutes).padStart(2, '0')}m</span>
                      </div>
                    </div>
                  </div>

                  <div className="cc-field-block">
                    <label className="cc-label cc-field-label" htmlFor="timezone-select">
                      {language === 'en' ? 'Timezone' : 'টাইমজোন'}
                    </label>
                    <select
                      id="timezone-select"
                      name="timezone"
                      className="cc-select cc-select--tz"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                    >
                      {TIMEZONES.map(tz => (
                        <option key={tz.id} value={tz.id}>{language === 'en' ? tz.label : tz.labelBn} ({tz.offset})</option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* ──────── 2. ACADEMIC CONFIGURATION ──────── */}
              <section className="cc-section cc-workflow-section" aria-labelledby="academic-configuration-title">
                <div className="cc-section__header">
                  <h2 id="academic-configuration-title" className="cc-section__title">
                    {language === 'en' ? '2. Syllabus' : '২. একাডেমিক কনফিগারেশন'}
                  </h2>
                </div>

                <div className="cc-academic-grid">
                  <div className="cc-config-group">
                    <span className="cc-label cc-field-label" id="standard-level-label">
                      {language === 'en' ? 'Level' : 'স্ট্যান্ডার্ড লেভেল'}
                    </span>
                    <div className="cc-level-chips" role="group" aria-labelledby="standard-level-label" {...detailErrors.invalidProps('level', { group: true })}>
                      <button
                        type="button"
                        className={`cc-level-chip ${level === 'hsc' ? 'cc-level-chip--active' : ''}`}
                        aria-pressed={level === 'hsc'}
                        onClick={() => handleLevelChange('hsc')}
                      >
                        <LuGraduationCap size={16} aria-hidden="true" />
                        <span>HSC</span>
                      </button>
                      <button
                        type="button"
                        className={`cc-level-chip ${level === 'admission' ? 'cc-level-chip--active' : ''}`}
                        aria-pressed={level === 'admission'}
                        onClick={() => handleLevelChange('admission')}
                      >
                        <LuLibrary size={16} aria-hidden="true" />
                        <span>{language === 'en' ? 'Admission' : 'এডমিশন'}</span>
                      </button>
                    </div>
                    <FieldError id={detailErrors.errorId('level')}>{detailErrors.message('level')}</FieldError>
                  </div>

                  {level === 'hsc' && (
                    <div className="cc-config-group cc-section-fade">
                      <span className="cc-label cc-field-label" id="hsc-subjects-label">
                        {language === 'en' ? 'Subjects' : 'বিষয় নির্বাচন করুন'}
                      </span>
                      <div className="cc-subject-grid" role="group" aria-labelledby="hsc-subjects-label" {...detailErrors.invalidProps('subjects', { group: true })}>
                        {HSC_SUBJECTS.map((sub) => {
                          const isSelected = selectedSubjects.includes(sub.id);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              className={`cc-subject-chip ${isSelected ? 'cc-subject-chip--active' : ''}`}
                              aria-pressed={isSelected}
                              onClick={() => toggleSubject(sub.id)}
                            >
                              {language === 'en' ? sub.labelEn : sub.labelBn}
                              {isSelected && <LuCircleCheck size={16} className="cc-subject-chip__check" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                      <FieldError id={detailErrors.errorId('subjects')}>{detailErrors.message('subjects')}</FieldError>
                    </div>
                  )}

                  {level === 'admission' && (
                    <>
                      <div className="cc-config-group cc-section-fade">
                        <span className="cc-label cc-field-label" id="admission-program-label">
                          {language === 'en' ? 'Admission test' : 'এডমিশন প্রোগ্রাম'}
                        </span>
                        <div className="cc-admission-chips" role="group" aria-labelledby="admission-program-label" {...detailErrors.invalidProps('admission', { group: true })}>
                          {ADMISSION_OPTIONS.map(opt => {
                            const OptionIcon = opt.icon;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                className={`cc-admission-chip ${selectedAdmission === opt.id ? 'cc-admission-chip--active' : ''}`}
                                aria-pressed={selectedAdmission === opt.id}
                                onClick={() => {
                                  setSelectedAdmission(opt.id);
                                  setVarsitySubtype('');
                                }}
                              >
                                <OptionIcon size={16} aria-hidden="true" />
                                <span>{language === 'en' ? opt.labelEn : opt.labelBn}</span>
                              </button>
                            );
                          })}
                        </div>
                        <FieldError id={detailErrors.errorId('admission')}>{detailErrors.message('admission')}</FieldError>
                      </div>

                      {selectedAdmission === 'varsity' && (
                        <div className="cc-config-group cc-section-fade">
                          <span className="cc-label cc-field-label" id="target-unit-label">
                            {language === 'en' ? 'Unit' : 'টার্গেট ইউনিট'}
                          </span>
                          <div className="cc-varsity-chips" role="group" aria-labelledby="target-unit-label" {...detailErrors.invalidProps('varsity', { group: true })}>
                            {VARSITY_OPTIONS.map(opt => {
                              const OptionIcon = opt.icon;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  className={`cc-varsity-chip ${varsitySubtype === opt.id ? 'cc-varsity-chip--active' : ''}`}
                                  aria-pressed={varsitySubtype === opt.id}
                                  onClick={() => setVarsitySubtype(opt.id)}
                                >
                                  <OptionIcon size={16} className="cc-varsity-chip__icon" aria-hidden="true" />
                                  <span>{language === 'en' ? opt.labelEn : opt.labelBn}</span>
                                </button>
                              );
                            })}
                          </div>
                          <FieldError id={detailErrors.errorId('varsity')}>{detailErrors.message('varsity')}</FieldError>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>

              {/* ──────── 3. QUESTION CONFIGURATION ──────── */}
              <section className="cc-section cc-workflow-section" aria-labelledby="question-configuration-title">
                <div className="cc-section__header">
                  <h2 id="question-configuration-title" className="cc-section__title">
                    {language === 'en' ? '3. Questions' : '৩. প্রশ্ন কনফিগারেশন'}
                  </h2>
                </div>

                <span className="cc-label cc-field-label" id="question-type-label">
                  {language === 'en' ? 'Question type' : 'প্রশ্নের ধরন'}
                </span>
                <div className="cc-qtype-chips" role="group" aria-labelledby="question-type-label" {...detailErrors.invalidProps('questionType', { group: true })}>
                  {questionTypeOptions.map(opt => {
                    const OptionIcon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`cc-qtype-chip ${questionType === opt.id ? 'cc-qtype-chip--active' : ''}`}
                        aria-pressed={questionType === opt.id}
                        onClick={() => setQuestionType(opt.id)}
                      >
                        <OptionIcon size={16} aria-hidden="true" />
                        <span>{language === 'en' ? opt.shortLabel : opt.shortLabelBn}</span>
                      </button>
                    );
                  })}
                </div>
                <FieldError id={detailErrors.errorId('questionType')}>{detailErrors.message('questionType')}</FieldError>
              </section>

              {/* ──────── PRIMARY ACTION ──────── */}
              <div className="cc-submit-bar">
                <button
                  type="button"
                  className="cc-submit-btn"
                  onClick={handleProceedToQuestions}
                >
                  <LuFileText size={18} aria-hidden="true" />
                  <span>{language === 'en' ? 'Continue to questions' : 'কনটেস্টের প্রশ্ন তৈরি করুন'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ════════════════════ PAST QUESTION VIEWER MODAL ════════════════════ */}
      {showQuestionsModal && selectedContestForView && (
        <ModalDialog
          className="mc-modal-card"
          aria-labelledby="mc-viewer-title"
          onClose={() => setShowQuestionsModal(false)}
        >
            <button
              type="button"
              className="mc-modal-close"
              onClick={() => setShowQuestionsModal(false)}
              aria-label={language === 'en' ? 'Close' : 'বন্ধ করুন'}
            >
              <LuX size={20} aria-hidden="true" />
            </button>
            <div className="mc-modal-header">
              <h2 id="mc-viewer-title">{selectedContestForView.name}</h2>
              <p>
                {selectedContestForView.questions?.length || 0} {language === 'en' ? 'questions' : 'টি প্রশ্ন'}
              </p>
            </div>

            <div className="mc-modal-content">
              {(!selectedContestForView.questions || selectedContestForView.questions.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--tp-ink-2)' }}>
                  {language === 'en' ? 'No questions in this contest.' : 'এই কনটেস্টে কোনো প্রশ্ন নেই।'}
                </div>
              ) : (
                selectedContestForView.questions.map((q, idx) => {
                  return (
                    <div key={idx} className="mc-question-item">
                      <div className="mc-q-header">
                        <span className="mc-q-num">
                          {language === 'en' ? `Question ${idx + 1}` : `প্রশ্ন ${idx + 1}`}
                        </span>
                        <div className="mc-q-tags">
                          {q.subject && <span className="mc-q-tag">{q.subject}</span>}
                          {q.paper && <span className="mc-q-tag">{q.paper} paper</span>}
                          {q.chapter && <span className="mc-q-tag">{q.chapter}</span>}
                        </div>
                      </div>

                      <div className="mc-q-text" dangerouslySetInnerHTML={{ __html: renderLatex(q.questionText) }} />

                      {q.imageUrl && (
                        <img src={q.imageUrl} alt="question illustration" className="mc-q-image" />
                      )}

                      {/* MCQ Options */}
                      {q.type === 'mcq' && q.options && q.options.length > 0 && (
                        <div className="mc-q-options">
                          {q.options.map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className={`mc-q-opt ${opt.isCorrect ? 'mc-q-opt--correct' : ''}`}
                            >
                              <strong>{['A', 'B', 'C', 'D'][oIdx] || oIdx + 1}.</strong> <span dangerouslySetInnerHTML={{ __html: renderLatex(opt.text) }} />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* CQ Parts */}
                      {q.type === 'cq' && q.cq && q.cq.parts && (
                        <div className="mc-q-cq-parts">
                          {q.cq.parts.map((p, pIdx) => (
                            <div key={pIdx} className="mc-q-cq-part">
                              <strong>({p.label})</strong> <span dangerouslySetInnerHTML={{ __html: renderLatex(p.text) }} />
                            </div>
                          ))}
                        </div>
                      )}

                      {q.solution && (
                        <div className="mc-q-solution">
                          <strong>{language === 'en' ? 'Solution' : 'ব্যাখ্যা/সমাধান'}</strong>
                          <p style={{ margin: '4px 0 0 0', lineHeight: '1.4' }} dangerouslySetInnerHTML={{ __html: renderLatex(q.solution) }} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
        </ModalDialog>
      )}

      {pendingDelete && (
        <ConfirmDialog
          title={language === 'en' ? `Delete “${pendingDelete.name}”?` : `“${pendingDelete.name}” মুছে ফেলবেন?`}
          confirmLabel={language === 'en' ? 'Delete contest' : 'কনটেস্ট মুছুন'}
          busyLabel={language === 'en' ? 'Deleting…' : 'মুছে ফেলা হচ্ছে…'}
          cancelLabel={language === 'en' ? 'Cancel' : 'বাতিল'}
          busy={deletingContest}
          onConfirm={() => handleDeleteContest(pendingDelete.id)}
          onCancel={() => setPendingDelete(null)}
        >
          <p>{language === 'en' ? "Its questions are deleted with it. This can't be undone." : 'এর সব প্রশ্নও মুছে যাবে। এই কাজ আর ফিরিয়ে আনা যাবে না।'}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
