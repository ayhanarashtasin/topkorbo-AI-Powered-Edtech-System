import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import english from '../../public/locales/en.json';
import { LanguageContext } from '../context/LanguageContext';
import ReadingBooks from './ReadingBooks';

vi.mock('../components/layout/Sidebar', () => ({ default: () => null }));
vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const SAMPLE_BOOKS = [
  {
    _id: 'book-1',
    title: 'Physics Mechanics Companion',
    description: 'Concept notes and solved examples for vector and rotational mechanics.',
    category: 'Academic',
    group: 'Science',
    subject: 'Physics',
    paper: '1st',
    chapterCount: 2,
    knowledgeStatus: 'completed',
    uploadedBy: { _id: 'teacher-1', name: 'Dr. Mahmud', email: 'mahmud@topkorbo.com' },
  },
  {
    _id: 'book-2',
    title: 'BUET Chemistry Rapid Guide',
    description: 'High-yield organic reaction maps for engineering admission.',
    category: 'Admission',
    group: 'Science',
    subject: 'Chemistry',
    paper: '2nd',
    chapterCount: 5,
    knowledgeStatus: 'processing',
    uploadedBy: { _id: 'teacher-2', name: 'Sadia Afrin', email: 'sadia@topkorbo.com' },
  },
  {
    _id: 'book-3',
    title: 'Accounting Principles Workbook',
    description: 'Practice ledgers for HSC Board exams.',
    category: 'Academic',
    group: 'Commerce',
    subject: 'Accounting',
    paper: '1st',
    chapterCount: 3,
    knowledgeStatus: 'completed',
    uploadedBy: { _id: 'teacher-2', name: 'Sadia Afrin', email: 'sadia@topkorbo.com' },
  },
];

const SAMPLE_CHAPTERS = [
  { _id: 'ch-1', order: 0, title: 'Vector Resolution' },
  { _id: 'ch-2', order: 1, title: 'Newtonian Dynamics' },
];

const t = (key, params = {}) => (
  english[key]
    ? english[key].replace(/\{(\w+)\}/g, (_, name) => (params[name] ?? `{${name}}`))
    : key
);

function renderReadingBooks(initialEntry = '/reading-books') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LanguageContext.Provider value={{ language: 'en', t }}>
        <Routes>
          <Route path="/reading-books" element={<ReadingBooks />} />
          <Route path="/reading-books/upload" element={<div>Upload Wizard</div>} />
          <Route path="/reading-books/:bookId/:chapterId" element={<div>PDF Reader View</div>} />
        </Routes>
      </LanguageContext.Provider>
    </MemoryRouter>
  );
}

describe('ReadingBooks page redesign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('topkorbo_role', 'student');
    localStorage.setItem('topkorbo_id', 'student-1');

    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = vi.fn(function showModal() {
        this.open = true;
      });
      HTMLDialogElement.prototype.close = vi.fn(function close() {
        this.open = false;
      });
    }

    globalThis.fetch = vi.fn(async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.includes('/books/taxonomy')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { subjects: ['Physics', 'Chemistry', 'Accounting'] } }),
        };
      }
      if (url.includes('/books/book-1/chapters')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { chapters: SAMPLE_CHAPTERS } }),
        };
      }
      if (init.method === 'DELETE' && url.includes('/books/book-1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true }),
        };
      }
      const parsed = new URL(url, 'http://localhost');
      const groupFilter = parsed.searchParams.get('group') || '';
      const categoryFilter = parsed.searchParams.get('category') || '';
      const subjectFilter = parsed.searchParams.get('subject') || '';
      const paperFilter = parsed.searchParams.get('paper') || '';
      const uploadedByFilter = parsed.searchParams.get('uploadedBy') || '';

      const books = SAMPLE_BOOKS.filter((book) => (
        (!groupFilter || book.group === groupFilter)
        && (!categoryFilter || book.category === categoryFilter)
        && (!subjectFilter || book.subject === subjectFilter)
        && (!paperFilter || book.paper === paperFilter)
        && (!uploadedByFilter || String(book.uploadedBy?._id) === uploadedByFilter)
      ));

      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { books } }),
      };
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders hero summary, academic/admission cards, and hides teacher upload for students', async () => {
    renderReadingBooks();

    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
    });

    const stats = document.querySelector('.rb-hero__stats');
    expect(stats).not.toBeNull();
    expect(stats.textContent).toMatch(/3 books across 3 subjects/);

    expect(screen.queryByRole('button', { name: /upload a book/i })).toBeNull();

    const admissionCard = screen.getByText('BUET Chemistry Rapid Guide').closest('article');
    expect(admissionCard).toHaveClass('rb-book-card--admission');

    const academicCard = screen.getByText('Physics Mechanics Companion').closest('article');
    expect(academicCard).toHaveClass('rb-book-card--academic');
  });

  it('filters by stream quick pills, live search, clear search, and active filter chips', async () => {
    const user = userEvent.setup();
    renderReadingBooks();

    await waitFor(() => {
      expect(screen.getByText('Accounting Principles Workbook')).toBeInTheDocument();
    });

    const streamGroup = screen.getByRole('group', { name: 'Academic stream' });
    await user.click(within(streamGroup).getByRole('button', { name: 'Commerce' }));

    await waitFor(() => {
      expect(screen.queryByText('Physics Mechanics Companion')).toBeNull();
      expect(screen.getByText('Accounting Principles Workbook')).toBeInTheDocument();
    });

    const searchInput = screen.getByRole('searchbox');
    await user.type(searchInput, 'Ledgers');
    expect(screen.getByText('Accounting Principles Workbook')).toBeInTheDocument();

    await user.type(searchInput, 'xyz');
    await waitFor(() => {
      expect(screen.getByText('No matching books')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /clear search/i }));
    await waitFor(() => {
      expect(screen.getByText('Accounting Principles Workbook')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /remove filter commerce/i }));
    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
    });
  });

  it('opens advanced filters panel and resets incompatible subject when changing stream', async () => {
    const user = userEvent.setup();
    renderReadingBooks('/reading-books?group=Science&subject=Physics');

    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
    });

    const filterPanel = document.getElementById('rb-filter-panel');
    expect(filterPanel).not.toBeNull();
    expect(filterPanel.hidden).toBe(false);

    const groupSelect = screen.getByLabelText('Group');
    await user.selectOptions(groupSelect, 'Commerce');

    await waitFor(() => {
      expect(screen.getByLabelText('Subject').value).toBe('');
      expect(screen.getByText('Accounting Principles Workbook')).toBeInTheDocument();
    });

    const toggleBtn = screen.getByRole('button', { name: /filters/i });
    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(filterPanel.hidden).toBe(true);
  });

  it('expands chapter drawer, formats chapter numbers, and handles chapter load retry', async () => {
    const user = userEvent.setup();
    let failChaptersOnce = true;
    const baseFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.includes('/books/book-1/chapters') && failChaptersOnce) {
        failChaptersOnce = false;
        return { ok: false, status: 500, json: async () => ({}) };
      }
      return baseFetch(input, init);
    });

    renderReadingBooks();

    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
    });

    const physicsCard = screen.getByText('Physics Mechanics Companion').closest('article');
    await user.click(within(physicsCard).getByRole('button', { name: /view chapters/i }));

    await waitFor(() => {
      expect(within(physicsCard).getByText(english['rb.chapters_error'])).toBeInTheDocument();
    });

    await user.click(within(physicsCard).getByRole('button', { name: english['common.retry'] }));

    await waitFor(() => {
      expect(within(physicsCard).getByText('01')).toBeInTheDocument();
      expect(within(physicsCard).getByText('Vector Resolution')).toBeInTheDocument();
    });

    const readerLink = within(physicsCard).getByRole('link', { name: /Vector Resolution/i });
    expect(readerLink.getAttribute('href')).toBe('/reading-books/book-1/ch-1?page=1');
  });

  it('shows teacher upload CTA, My Uploads filter, and owner delete confirmation dialog', async () => {
    const user = userEvent.setup();
    localStorage.setItem('topkorbo_role', 'teacher');
    localStorage.setItem('topkorbo_id', 'teacher-1');
    localStorage.setItem('topkorbo_email', 'mahmud@topkorbo.com');

    renderReadingBooks();

    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /upload a book/i })).toBeInTheDocument();

    const myUploadsBtn = screen.getByRole('button', { name: /my uploads/i });
    await user.click(myUploadsBtn);

    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
      expect(screen.queryByText('BUET Chemistry Rapid Guide')).toBeNull();
    });

    const physicsCard = screen.getByText('Physics Mechanics Companion').closest('article');
    await user.click(within(physicsCard).getByRole('button', { name: /delete physics mechanics companion/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Delete this book?')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /delete book/i }));

    await waitFor(() => {
      expect(screen.queryByText('Physics Mechanics Companion')).toBeNull();
    });
  });

  it('shows error state retry when books API fails and recovers on retry', async () => {
    const user = userEvent.setup();
    let failBooksOnce = true;
    const baseFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.endsWith('/books') && failBooksOnce) {
        failBooksOnce = false;
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return baseFetch(input, init);
    });

    renderReadingBooks();

    await waitFor(() => {
      expect(screen.getByText('Couldn’t load books')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /try again/i }));

    await waitFor(() => {
      expect(screen.getByText('Physics Mechanics Companion')).toBeInTheDocument();
    });
  });
});
