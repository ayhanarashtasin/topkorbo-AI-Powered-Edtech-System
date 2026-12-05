import { Link } from 'react-router-dom';
import { useLanguage } from '../../hooks/useLanguage';
import BrandMark from '../landing/BrandMark';
import '../landing/landing.css';
import './Footer.css';

export default function Footer() {
  const { t, language, toggleLanguage } = useLanguage();

  const columns = [
    {
      title: t('footer.platform'),
      links: [
        { label: t('footer.features'), href: '#features', isRoute: false },
        { label: t('footer.arena'), href: '#arena', isRoute: false },
        { label: t('footer.ai_tutor'), href: '#ai', isRoute: false },
        { label: t('footer.battle_arena'), href: '#battle', isRoute: false },
        { label: t('footer.qbank'), href: '#questionbank', isRoute: false },
      ],
    },
    {
      title: t('footer.workspace'),
      links: [
        { label: t('footer.qbank'), href: '/qbank', isRoute: true },
        { label: t('footer.mock_test'), href: '/mock-test', isRoute: true },
        { label: t('footer.reading_library'), href: '/reading-books', isRoute: true },
        { label: t('footer.ielts'), href: '/ielts-prep', isRoute: true },
        { label: t('footer.community'), href: '/forum', isRoute: true },
      ],
    },
    {
      title: t('footer.company'),
      links: [
        { label: t('footer.mentors'), href: '/student/find-mentor', isRoute: true },
        { label: t('footer.become_teacher'), href: '/teacher', isRoute: true },
        { label: t('footer.pricing'), href: '/pricing', isRoute: true },
        { label: t('footer.help'), href: '/support', isRoute: true },
      ],
    },
  ];

  return (
    <footer className="lp-footer" id="footer">
      <div className="lp-container">
        <div className="lp-footer__grid">
          <div className="lp-footer__brand">
            <a href="/" className="lp-footer__logo" aria-label={t('nav.home')}>
              <BrandMark size={20} className="lp-footer__mark" />
              <span>TopKorbo</span>
            </a>
            <p className="lp-footer__tagline">{t('footer.made_in')}</p>
          </div>

          {columns.map((col) => (
            <div className="lp-footer__column" key={col.title}>
              <h3 className="lp-footer__col-title">{col.title}</h3>
              <ul className="lp-footer__links">
                {col.links.map((item) => (
                  <li key={`${col.title}-${item.href}`}>
                    {item.isRoute ? (
                      <Link to={item.href} className="lp-footer__link">
                        {item.label}
                      </Link>
                    ) : (
                      <a href={item.href} className="lp-footer__link">
                        {item.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="lp-footer__bottom">
          <p className="lp-footer__copyright">{t('footer.copyright')}</p>
          <button
            type="button"
            className="lp-footer__lang"
            onClick={toggleLanguage}
            aria-label={t('nav.lang_switch')}
          >
            <span lang={language === 'en' ? 'bn' : 'en'}>
              {language === 'en' ? 'বাংলা' : 'English'}
            </span>
          </button>
        </div>
      </div>
    </footer>
  );
}
