import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiBookOpen, FiCamera, FiCreditCard, FiLink2, FiLogOut, FiMonitor, FiMoon, FiSun, FiUser } from 'react-icons/fi';
import { FcGoogle } from 'react-icons/fc';
import Sidebar from '../components/layout/Sidebar';
import PlanPanel from '../components/settings/PlanPanel';
import { useLanguage } from '../hooks/useLanguage';
import { clearAuthStorage, syncUserStorage } from '../utils/authStorage';
import {
  COLOR_SCHEME_STORAGE_KEY,
  getStoredColorScheme,
  getSystemColorScheme,
  setColorSchemePreference
} from '../utils/studentMotion';
import './Setting.css';

const APPEARANCE_OPTIONS = [
  { value: 'light', labelKey: 'settings.appearance.light', Icon: FiSun },
  { value: 'dark', labelKey: 'settings.appearance.dark', Icon: FiMoon },
  { value: 'system', labelKey: 'settings.appearance.system', Icon: FiMonitor }
];

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const SECTIONS = [
  { id: 'personal', icon: FiUser },
  { id: 'academic', icon: FiBookOpen },
  { id: 'linking', icon: FiLink2 },
  { id: 'subscription', icon: FiCreditCard }
];
const STUDENT_BATCHES = ['2024', '2025', '2026', '2027'];
const MENTOR_BATCHES = ['2020', '2021', '2022', '2023', '2024', '2025'];
const GUIDE_AREAS = ['Medical', 'Engineering', 'University', 'Academic', 'IELTS'];

function signOut() {
  clearAuthStorage();
  localStorage.removeItem('topkorbo_phone');
  window.location.href = '/';
}

function cacheProfile(user) {
  try {
    syncUserStorage(user);
  } catch {
    // The profile is already loaded or saved even if browser storage is full.
  }
}

function formFromProfile(profile) {
  return {
    fullName: profile.name || '',
    collegeName: profile.collegeName || '',
    hscBatch: profile.hscBatch || '2025',
    stream: profile.stream || 'Science',
    academicStatus: profile.academicStatus || 'HSC 2nd Year',
    medium: profile.medium || 'Bangla Medium',
    district: profile.district || 'Dhaka',
    division: profile.division || 'Dhaka',
    areaName: profile.areaName || '',
    dob: profile.dob?.slice(0, 10) || '',
    gender: profile.gender || 'Male',
    optionalSubject: profile.optionalSubject || 'Math',
    aspirations: profile.aspirations || [],
    avatar: profile.avatar || '',
    studentIdNumber: profile.studentIdNumber || '',
    studentIdCardPhoto: profile.studentIdCardPhoto || '',
    nidPhoto: profile.nidPhoto || '',
    ieltsScore: profile.ieltsScore ?? '',
    ieltsTrf: profile.ieltsTrf || '',
    interestedToGuide: profile.interestedToGuide || [],
    universityName: profile.universityName || '',
    department: profile.department || '',
    currentYearSemester: profile.currentYearSemester || '',
    admissionAchievement: profile.admissionAchievement || ''
  };
}

function SettingsField({ as: Control = 'input', label, name, children, ...props }) {
  const id = `setting-${name}`;

  return (
    <div className="setting-field">
      <label htmlFor={id}>{label}</label>
      <Control id={id} name={name} className="setting-control" {...props}>
        {children}
      </Control>
    </div>
  );
}

function SettingsUpload({ name, label, accept, onChange, describedBy, children }) {
  const id = `setting-${name}`;

  return (
    <div className="setting-upload">
      <input
        className="setting-upload__input"
        type="file"
        id={id}
        name={name}
        accept={accept}
        aria-describedby={describedBy}
        onChange={onChange}
      />
      <label className="setting-secondary" htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export default function Setting() {
  const { t, language } = useLanguage();
  const [searchParams] = useSearchParams();
  const requestedSection = searchParams.get('section');
  const section = SECTIONS.some(({ id }) => id === requestedSection) ? requestedSection : 'personal';
  const isEditing = section === 'personal' || section === 'academic';
  const [user, setUser] = useState(() => ({
    name: localStorage.getItem('topkorbo_name') || '',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student'
  }));
  const [form, setForm] = useState(() => formFromProfile(user));
  const [profileState, setProfileState] = useState('loading');
  const [googleLinked, setGoogleLinked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedForm, setSavedForm] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [readingFiles, setReadingFiles] = useState(false);
  const fileReaders = useRef(new Map());
  const isMentor = user.role === 'tutor' || user.role === 'teacher';
  const isStudentThemeEnabled = !isMentor && (user?.role || '').toLowerCase() !== 'admin';
  const roleLabel = user.role === 'tutor' ? 'mentor' : user.role === 'teacher' ? 'teacher' : 'student';
  const [streak] = useState(() => Number(localStorage.getItem('topkorbo_streak')) || 0);
  const [colorScheme, setColorScheme] = useState(getStoredColorScheme);
  const [systemScheme, setSystemScheme] = useState(getSystemColorScheme);

  useEffect(() => {
    if (!isStudentThemeEnabled) return undefined;
    const mediaQuery = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

    const handleMediaChange = (event) => {
      // Only update the displayed OS hint; never clear the user's explicit light/dark override.
      setSystemScheme(event.matches ? 'dark' : 'light');
    };
    const handleStorage = (event) => {
      if (event.key === null || event.key === COLOR_SCHEME_STORAGE_KEY) {
        setColorScheme(getStoredColorScheme());
      }
    };

    mediaQuery?.addEventListener?.('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      mediaQuery?.removeEventListener?.('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isStudentThemeEnabled]);

  const handleColorSchemeChange = (nextScheme) => {
    setColorScheme(setColorSchemePreference(nextScheme));
  };

  useEffect(() => {
    const token = localStorage.getItem('topkorbo_token');
    if (!token) {
      window.location.href = '/';
      return undefined;
    }

    const controller = new AbortController();
    async function loadProfile() {
      try {
        const response = await fetch(`${API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal
        });
        if (response.status === 401) {
          signOut();
          return;
        }
        const { success, data } = await response.json();
        if (!response.ok || !success || !data) {
          setProfileState('error');
          return;
        }
        const profile = { name: data.name, avatar: data.avatar || '', email: data.email, role: data.role };
        setUser(profile);
        setForm(formFromProfile(data));
        setGoogleLinked(Boolean(data.googleId && !/^(topkorbo-guest-|seed-admin:)/.test(data.googleId)));
        setProfileState('ready');
        cacheProfile(profile);
      } catch {
        if (!controller.signal.aborted) setProfileState('error');
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, []);

  function updateField(name, value) {
    setSaveError('');
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function field(name) {
    return {
      name,
      value: form[name],
      onChange: (event) => updateField(name, event.target.value)
    };
  }

  function handleUpload(event) {
    const { files, name } = event.currentTarget;
    const file = files[0];
    if (!file) return;
    if (name === 'ieltsTrf') {
      setUploadError('');
      if (file.type !== 'application/pdf') {
        setUploadError(t('settings.upload.pdf_error'));
        event.currentTarget.value = '';
        return;
      }
    }

    const reader = new FileReader();
    fileReaders.current.set(name, reader);
    setReadingFiles(true);
    reader.onloadend = () => {
      if (fileReaders.current.get(name) !== reader) return;
      fileReaders.current.delete(name);
      setReadingFiles(fileReaders.current.size > 0);
      if (reader.error) {
        setSaveError(t('settings.upload.read_error'));
      } else {
        updateField(name, reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function toggleGuideArea(area) {
    setSaveError('');
    setForm((previous) => ({
      ...previous,
      interestedToGuide: previous.interestedToGuide.includes(area)
        ? previous.interestedToGuide.filter((value) => value !== area)
        : [...previous.interestedToGuide, area]
    }));
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving || fileReaders.current.size) return;
    setSaving(true);
    setSavedForm(null);
    setSaveError('');
    const { fullName, collegeName, hscBatch, dob, gender, avatar, interestedToGuide } = form;
    const profile = { name: fullName, collegeName, hscBatch, dob, gender, avatar };
    const payload = isMentor ? {
      ...profile,
      studentIdNumber: form.studentIdNumber,
      studentIdCardPhoto: form.studentIdCardPhoto,
      nidPhoto: form.nidPhoto,
      ieltsScore: interestedToGuide.includes('IELTS') ? form.ieltsScore : '',
      ieltsTrf: interestedToGuide.includes('IELTS') ? form.ieltsTrf : '',
      interestedToGuide,
      universityName: form.universityName,
      department: form.department,
      currentYearSemester: form.currentYearSemester,
      admissionAchievement: form.admissionAchievement
    } : {
      ...profile,
      stream: form.stream,
      academicStatus: form.academicStatus,
      medium: form.medium,
      district: form.district,
      division: form.division,
      areaName: form.areaName,
      optionalSubject: form.optionalSubject,
      aspirations: form.aspirations.length ? form.aspirations : ['Engineering']
    };

    try {
      const response = await fetch(`${API_BASE}/auth/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('topkorbo_token')}`
        },
        body: JSON.stringify(payload)
      });
      const { success, data, message } = await response.json();
      if (!response.ok || !success || !data) {
        setSaveError(response.status < 500 && message ? message : t('settings.error'));
        return;
      }
      const updatedUser = { name: data.name, avatar: data.avatar || '', email: data.email, role: data.role || user.role };
      setUser(updatedUser);
      setSavedForm(form);
      cacheProfile(updatedUser);
    } catch {
      setSaveError(t('settings.network_error'));
    } finally {
      setSaving(false);
    }
  }

  const batches = isMentor ? MENTOR_BATCHES : STUDENT_BATCHES;
  const batchOptions = batches.includes(form.hscBatch) ? batches : [form.hscBatch, ...batches];
  const batchLabel = (year) => t('settings.option.hsc', { year });
  const academicInfo = isMentor
    ? [form.universityName, form.department, form.district].filter(Boolean)
    : [batchLabel(form.hscBatch), form.district];
  const sectionTitle = section === 'academic' && isMentor
    ? t('settings.mentor.academic')
    : t(`settings.tab.${section}`);

  return (
    <div className="dashboard-container setting-shell">
      <Sidebar activeTab="settings" user={user} />
      <main className="dashboard-main setting-main">
        <div className="dashboard-settings">
          <div className="setting-body">
            <div className="setting-heading">
              <h1>{t('settings.title')}</h1>
              <button type="button" className="setting-signout" onClick={signOut}>
                <FiLogOut aria-hidden="true" />{t('settings.signout')}
              </button>
            </div>

            <header className="setting-profile">
              <div className="setting-profile__identity">
                <div className="setting-profile__avatar" aria-hidden="true">
                  {form.avatar ? (
                    <img src={form.avatar} referrerPolicy="no-referrer" alt="" width={56} height={56} />
                  ) : (user.name?.trim().charAt(0).toUpperCase() || <FiUser />)}
                </div>
                <div className="setting-profile__details">
                  <strong>{user.name}</strong>
                  {user.email && <p>{user.email}</p>}
                  <p>{t(`settings.role.${roleLabel}`)}{profileState === 'ready' && ` · ${t('settings.status')}`}</p>
                </div>
                {profileState === 'ready' && (
                  <SettingsUpload
                    name="avatar"
                    label={<><FiCamera aria-hidden="true" />{t('settings.change_picture')}</>}
                    accept="image/*"
                    onChange={handleUpload}
                  />
                )}
              </div>
              {profileState === 'ready' && (
                <div className="setting-profile__record">
                  <span><FiBookOpen aria-hidden="true" />{academicInfo.join(' · ')}</span>
                  {!isMentor && <span>{t('settings.streak', { count: new Intl.NumberFormat(language).format(streak) })}</span>}
                </div>
              )}
            </header>

            {isStudentThemeEnabled && (
              <fieldset className="setting-appearance">
                <legend className="setting-appearance__legend">{t('settings.appearance.title')}</legend>
                <div className="setting-appearance__row">
                  <p className="setting-appearance__desc">{t('settings.appearance.desc')}</p>
                  <div className="setting-appearance__options">
                    {APPEARANCE_OPTIONS.map(({ value, labelKey, Icon }) => (
                      <label key={value} className="setting-appearance__option">
                        <input
                          className="setting-appearance__input"
                          type="radio"
                          name="color-scheme"
                          value={value}
                          checked={colorScheme === value}
                          onChange={() => handleColorSchemeChange(value)}
                        />
                        <Icon aria-hidden="true" />
                        <span className="setting-appearance__option-label">
                          <span>{t(labelKey)}</span>
                          {value === 'system' && (
                            <small className="setting-appearance__state">
                              {t(systemScheme === 'dark' ? 'settings.appearance.currently_dark' : 'settings.appearance.currently_light')}
                            </small>
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </fieldset>
            )}

            <div className="setting-workspace">
              <nav className="setting-menu" aria-label={t('settings.title')}>
                {SECTIONS.map(({ id, icon: Icon }) => {
                  const nextParams = new URLSearchParams(searchParams);
                  if (id === 'personal') nextParams.delete('section');
                  else nextParams.set('section', id);

                  return (
                    <Link key={id} to={{ search: nextParams.toString() }} aria-current={section === id ? 'page' : undefined}>
                      <Icon aria-hidden="true" />{t(`settings.tab.${id}`)}
                    </Link>
                  );
                })}
              </nav>

              <section className="setting-panel">
                <h2 id="setting-section-heading">{sectionTitle}</h2>
                {section === 'subscription' && <PlanPanel />}

                {section !== 'subscription' && profileState !== 'ready' && (
                  <p role="status" className="setting-help">
                    {t(profileState === 'loading' ? 'settings.loading' : 'settings.load_error')}
                  </p>
                )}

                {section === 'linking' && profileState === 'ready' && (
                  <div className="setting-linked">
                    <FcGoogle size={24} aria-hidden="true" />
                    <div className="setting-linked__details">
                      <h3>{t('settings.linking.google')}</h3>
                      {googleLinked && <p>{user.email}</p>}
                    </div>
                    <span className={googleLinked ? 'setting-linked__connected' : 'setting-help'}>
                      {t(googleLinked ? 'settings.linking.status' : 'settings.linking.not_connected')}
                    </span>
                  </div>
                )}
                {section === 'linking' && googleLinked && (
                  <p className="setting-linked__hint">{t('settings.linking.desc')}</p>
                )}

                {isEditing && profileState === 'ready' && (
                  <form method="post" className="setting-form" aria-labelledby="setting-section-heading" onSubmit={handleSave}>
                    {section === 'personal' ? (
                      <>
                        <SettingsField {...field('fullName')} label={t('settings.field.fullname')} autoComplete="name" />
                        {!isMentor && (
                          <>
                            <div className="setting-fields">
                              <SettingsField {...field('district')} label={t('settings.field.district')} autoComplete="address-level2" />
                              <SettingsField {...field('division')} label={t('settings.field.division')} autoComplete="address-level1" />
                            </div>
                            <SettingsField {...field('areaName')} label={t('settings.field.area')} autoComplete="address-level3" />
                          </>
                        )}
                        <div className="setting-fields">
                          <SettingsField {...field('dob')} label={t('settings.field.dob')} type="date" autoComplete="bday" />
                          <SettingsField as="select" {...field('gender')} label={t('settings.field.gender')} autoComplete="sex">
                            {isMentor && <option value="">{t('settings.option.gender.unspecified')}</option>}
                            <option value="Male">{t('settings.option.gender.male')}</option>
                            <option value="Female">{t('settings.option.gender.female')}</option>
                          </SettingsField>
                        </div>
                        {isMentor && (
                          <fieldset className="setting-group">
                            <legend>{t('settings.mentor.identity')}</legend>
                            <SettingsUpload name="nidPhoto" label={t('settings.mentor.nid')} accept="image/*" onChange={handleUpload} />
                            {form.nidPhoto && <img className="setting-document" src={form.nidPhoto} alt={t('settings.mentor.nid_preview')} width={240} height={120} />}
                            <div className="setting-fields">
                              <SettingsField {...field('studentIdNumber')} label={t('settings.mentor.student_id')} autoComplete="off" />
                              <SettingsUpload name="studentIdCardPhoto" label={t('settings.mentor.id_photo')} accept="image/*" onChange={handleUpload} />
                            </div>
                            {form.studentIdCardPhoto && <img className="setting-document" src={form.studentIdCardPhoto} alt={t('settings.mentor.id_preview')} width={240} height={120} />}
                          </fieldset>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="setting-fields">
                          <SettingsField {...field('collegeName')} label={t('settings.field.college')} placeholder={t('settings.field.college.placeholder')} />
                          <SettingsField as="select" {...field('hscBatch')} label={t('settings.field.batch')}>
                            {batchOptions.map((year) => <option key={year} value={year}>{batchLabel(year)}</option>)}
                          </SettingsField>
                        </div>
                        {isMentor ? (
                          <>
                            <div className="setting-fields">
                              <SettingsField {...field('universityName')} label={t('settings.mentor.university')} />
                              <SettingsField {...field('department')} label={t('settings.mentor.department')} />
                            </div>
                            <SettingsField {...field('currentYearSemester')} label={t('settings.mentor.semester')} />
                            <fieldset className="setting-group">
                              <legend>{t('settings.mentor.guide')}</legend>
                              <div className="setting-guide-areas">
                                {GUIDE_AREAS.map((area) => (
                                  <label key={area} htmlFor={`setting-guide-${area}`}>
                                    <input
                                      type="checkbox"
                                      id={`setting-guide-${area}`}
                                      name="interestedToGuide"
                                      value={area}
                                      checked={form.interestedToGuide.includes(area)}
                                      onChange={() => toggleGuideArea(area)}
                                    />
                                    {t(`settings.mentor.guide.${area.toLowerCase()}`)}
                                  </label>
                                ))}
                              </div>
                              {form.interestedToGuide.includes('IELTS') && (
                                <div className="setting-fields">
                                  <SettingsField {...field('ieltsScore')} label={t('settings.mentor.ielts_score')} inputMode="decimal" placeholder="7.5" />
                                  <SettingsUpload
                                    name="ieltsTrf"
                                    label={t('settings.mentor.ielts_trf')}
                                    accept="application/pdf"
                                    onChange={handleUpload}
                                    describedBy="setting-upload-message"
                                  >
                                    <span id="setting-upload-message" className={uploadError ? 'setting-error' : 'setting-help'} role="status">
                                      {uploadError || (form.ieltsTrf && t('settings.upload.selected'))}
                                    </span>
                                  </SettingsUpload>
                                </div>
                              )}
                            </fieldset>
                            <SettingsField as="textarea" {...field('admissionAchievement')} label={t('settings.mentor.achievements')} rows={3} />
                          </>
                        ) : (
                          <>
                            <div className="setting-fields">
                              <SettingsField as="select" {...field('academicStatus')} label={t('settings.field.status')}>
                                <option value="HSC 1st Year">{t('settings.option.status.1')}</option>
                                <option value="HSC 2nd Year">{t('settings.option.status.2')}</option>
                                <option value="HSC Passed">{t('settings.option.status.passed')}</option>
                                <option value="Admission Candidate">{t('settings.option.status.candidate')}</option>
                              </SettingsField>
                              <SettingsField as="select" {...field('medium')} label={t('settings.field.medium')}>
                                <option value="Bangla Medium">{t('settings.option.medium.bangla')}</option>
                                <option value="English Version">{t('settings.option.medium.english_ver')}</option>
                                <option value="English Medium">{t('settings.option.medium.english_med')}</option>
                              </SettingsField>
                            </div>
                            <div className="setting-fields">
                              <SettingsField as="select" {...field('stream')} label={t('settings.field.stream')}>
                                <option value="Science">{t('settings.option.stream.science')}</option>
                                <option value="Business Studies">{t('settings.option.stream.business')}</option>
                                <option value="Humanities">{t('settings.option.stream.humanities')}</option>
                              </SettingsField>
                              <SettingsField
                                as="select"
                                name="aspirations"
                                label={t('settings.field.goal')}
                                value={form.aspirations[0] || 'Engineering'}
                                onChange={(event) => updateField('aspirations', [event.target.value])}
                              >
                                <option value="Engineering">{t('settings.option.goal.engineering')}</option>
                                <option value="University">{t('settings.option.goal.university')}</option>
                                <option value="Medical">{t('settings.option.goal.medical')}</option>
                              </SettingsField>
                            </div>
                            <div className="setting-fields">
                              <SettingsField as="select" {...field('optionalSubject')} label={t('settings.field.optional_subject')}>
                                <option value="Math">{t('settings.option.subject.math')}</option>
                                <option value="Biology">{t('settings.option.subject.biology')}</option>
                                <option value="Statistics">{t('settings.option.subject.statistics')}</option>
                              </SettingsField>
                            </div>
                          </>
                        )}
                      </>
                    )}
                    <footer className="setting-form__footer">
                      <button type="submit" className="setting-primary" disabled={saving || readingFiles}>
                        {t(saving ? 'settings.saving' : readingFiles ? 'settings.upload.reading' : 'settings.save')}
                      </button>
                      <p className={saveError ? 'setting-error' : 'setting-success'} role="status">
                        {saveError || (savedForm === form && t('settings.success'))}
                      </p>
                    </footer>
                  </form>
                )}
              </section>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
