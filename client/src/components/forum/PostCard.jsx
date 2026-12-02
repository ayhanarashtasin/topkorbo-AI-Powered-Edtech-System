/**
 * PostCard - Renders a single post within the forum feed.
 *
 * Handles optimistic UI updates for reactions and bookmarks, subscribes to
 * live WebSocket `reaction:update` events, and keeps keyboard-accessible
 * overflow actions with safe inline delete confirmation.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  HiBookmark,
  HiDotsHorizontal,
  HiFlag,
  HiHeart,
  HiOutlineArrowRight,
  HiOutlineBookmark,
  HiOutlineChatAlt2,
  HiOutlineHeart,
  HiOutlinePencilAlt,
  HiOutlineQuestionMarkCircle,
  HiOutlineStar,
  HiOutlineTrash
} from 'react-icons/hi';
import toast from 'react-hot-toast';
import { UserAvatarLink } from './UserAvatar';
import { useForum } from '../../context/ForumContext';
import forumApi from '../../services/forumApi';
import ReportModal from './ReportModal';
import { sanitizeHtml } from '../../utils/safeHtml';

/** Convert a timestamp into a short human-readable relative string. */
function formatRelative(date) {
  if (!date) return '';
  const t = new Date(date).getTime();
  const diff = Date.now() - t;
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;
  if (diff < min) return 'just now';
  if (diff < hour) return `${Math.floor(diff / min)}m`;
  if (diff < day) return `${Math.floor(diff / hour)}h`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d`;
  return new Date(date).toLocaleDateString();
}

export default function PostCard({ post, onDelete, onBookmarkChange, detail = false }) {
  const navigate = useNavigate();
  const { user, toggleReaction, subscribeReaction, toggleBookmark } = useForum();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const menuTrigger = useRef(null);
  const menuContainer = useRef(null);
  const menuListRef = useRef(null);
  const cancelDeleteRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const isOwner = user && String(user._id) === String(post.author?._id);
  const userId = user?._id ? String(user._id) : null;

  const [counts, setCounts] = useState(post.reactionsCount || { like: 0, love: 0 });
  const [myReaction, setMyReaction] = useState(post.userReaction || null);
  const [bookmarked, setBookmarked] = useState(!!post.bookmarked);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event) => {
      if (!menuContainer.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [menuOpen]);

  useEffect(() => {
    if (!post?._id) return;
    const off = subscribeReaction('post', post._id, (payload) => {
      setCounts(payload.counts);
      if (payload.userId && userId && String(payload.userId) === userId) {
        setMyReaction(payload.userReaction);
      }
    });
    return () => off && off();
  }, [post?._id, subscribeReaction, userId]);

  async function react(type) {
    if (busy) return;
    setBusy(true);
    setCounts((c) => {
      const next = { ...c };
      if (myReaction === type) {
        next[type] = Math.max(0, (next[type] || 0) - 1);
      } else {
        if (myReaction) next[myReaction] = Math.max(0, (next[myReaction] || 0) - 1);
        next[type] = (next[type] || 0) + 1;
      }
      return next;
    });
    setMyReaction((cur) => (cur === type ? null : type));
    try {
      const result = await toggleReaction({
        targetType: 'post',
        target: post._id,
        type
      });
      setCounts(result.counts);
      setMyReaction(result.userReaction);
    } catch {
      setCounts(post.reactionsCount || { like: 0, love: 0 });
      setMyReaction(post.userReaction || null);
    } finally {
      setBusy(false);
    }
  }

  async function bookmark() {
    const prev = bookmarked;
    setBookmarked(!prev);
    try {
      const r = await toggleBookmark(post._id);
      setBookmarked(!!r.bookmarked);
      onBookmarkChange?.(!!r.bookmarked);
    } catch {
      setBookmarked(prev);
    }
  }

  function handleMenuKeyDown(event) {
    if (!menuOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setMenuOpen(true);
        requestAnimationFrame(() => {
          menuListRef.current?.querySelector('[role="menuitem"]')?.focus();
        });
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      setMenuOpen(false);
      menuTrigger.current?.focus();
      return;
    }

    const items = Array.from(menuListRef.current?.querySelectorAll('[role="menuitem"]') || []);
    if (!items.length) return;
    const currentIndex = items.indexOf(document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    }
  }

  async function handleConfirmDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await forumApi.deletePost(post._id);
      toast.success('Post deleted');
      onDelete?.(post._id);
    } catch (error) {
      toast.error(error?.message || 'Could not delete post');
      setDeleting(false);
    }
  }

  const isQuestion = post.type === 'question';
  const categoryLabel = post.category || 'General';
  const isTutor = post.author?.forumRole === 'tutor' || post.author?.forumRole === 'teacher' || post.author?.role === 'tutor';

  return (
    <article className={`forum-post ${isQuestion ? 'forum-post--question' : ''}`}>
      <div className="forum-post__header" lang="en">
        <UserAvatarLink user={post.author} />
        <div className="forum-post__author-block">
          <span className="forum-post__author-name">
            {post.author?.name || 'Unknown'}
            {isTutor ? (
              <span className="forum-role-badge forum-role-badge--tutor" title="Tutor">
                Tutor
              </span>
            ) : null}
            {post.author?.forumRole === 'admin' ? (
              <span className="forum-role-badge forum-role-badge--admin">
                Admin
              </span>
            ) : null}
            {post.author?.reputation > 0 ? (
              <span className="forum-rep" title="Reputation">
                <HiOutlineStar size={13} aria-hidden="true" />
                {post.author.reputation}
              </span>
            ) : null}
          </span>
          <span className="forum-post__author-meta">
            {post.author?.username ? <span>@{post.author.username} ·</span> : null}
            <span>{formatRelative(post.createdAt)} {post.isEdited ? '(edited)' : ''}</span>
          </span>
        </div>

        <div className="forum-post__badges">
          {isQuestion ? (
            <span className="forum-post__type forum-post__type--question">
              <HiOutlineQuestionMarkCircle size={14} aria-hidden="true" />
              Question
            </span>
          ) : null}
          {!detail ? (
            <Link
              className="forum-post__category forum-post__category--link"
              to={`/forum?category=${encodeURIComponent(categoryLabel)}`}
            >
              {categoryLabel}
            </Link>
          ) : (
            <span className="forum-post__category">{categoryLabel}</span>
          )}
        </div>
      </div>

      {post.title ? (
        <h2 className="forum-post__title">
          {detail ? post.title : <Link to={`/forum/post/${post._id}`}>{post.title}</Link>}
        </h2>
      ) : null}

      <div
        className="forum-post__body"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.contentHtml || '') }}
      />

      {!detail && !post.title ? (
        <Link className="forum-post__open-link" lang="en" to={`/forum/post/${post._id}`}>
          <span>Open discussion</span>
          <HiOutlineArrowRight size={15} aria-hidden="true" />
        </Link>
      ) : null}

      {post.images && post.images.length > 0 ? (
        <div className="forum-post__media">
          {post.images.map((img, i) => (
            <a key={i} href={img.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
              <img
                src={img.url}
                alt={post.title ? `Attachment for ${post.title}` : 'Discussion attachment'}
                width="720"
                height="420"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </a>
          ))}
        </div>
      ) : null}

      {post.tags && post.tags.length > 0 ? (
        <div className="forum-post__tags">
          {post.tags.map((tag) => (
            <span key={tag} className="forum-tag">#{tag}</span>
          ))}
        </div>
      ) : null}

      <div className="forum-post__actions" lang="en">
        <button
          type="button"
          className={`forum-action-btn ${myReaction === 'like' ? 'forum-action-btn--active' : ''}`}
          onClick={(e) => { e.stopPropagation(); react('like'); }}
          disabled={busy}
          aria-pressed={myReaction === 'like'}
        >
          <HiOutlineHeart size={18} aria-hidden="true" />
          <span className="forum-action-btn__count">{counts.like || 0}</span>
          <span>Like</span>
        </button>
        <button
          type="button"
          className={`forum-action-btn forum-action-btn--love ${myReaction === 'love' ? 'forum-action-btn--active' : ''}`}
          onClick={(e) => { e.stopPropagation(); react('love'); }}
          disabled={busy}
          aria-pressed={myReaction === 'love'}
        >
          <HiHeart size={18} aria-hidden="true" />
          <span className="forum-action-btn__count">{counts.love || 0}</span>
          <span>Love</span>
        </button>
        <Link
          className="forum-action-btn"
          to={`/forum/post/${post._id}`}
        >
          <HiOutlineChatAlt2 size={18} aria-hidden="true" />
          <span className="forum-action-btn__count">{post.commentsCount || 0}</span>
          <span>Comments</span>
        </Link>

        <div className="forum-post__actions-end">
          <button
            type="button"
            className={`forum-action-btn ${bookmarked ? 'forum-action-btn--active' : ''}`}
            onClick={(e) => { e.stopPropagation(); bookmark(); }}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? 'Remove from saved discussions' : 'Save discussion'}
          >
            {bookmarked ? <HiBookmark size={18} aria-hidden="true" /> : <HiOutlineBookmark size={18} aria-hidden="true" />}
            <span>{bookmarked ? 'Saved' : 'Save'}</span>
          </button>

          <div
            className="forum-post__menu"
            ref={menuContainer}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
            }}
            onKeyDown={handleMenuKeyDown}
          >
            <button
              type="button"
              ref={menuTrigger}
              className="forum-action-btn forum-action-btn--icon"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="More discussion actions"
            >
              <HiDotsHorizontal size={18} aria-hidden="true" />
            </button>
            {menuOpen ? (
              <div ref={menuListRef} className="forum-menu-list" role="menu" aria-label="Discussion actions">
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      className="forum-menu-item"
                      onClick={() => { setMenuOpen(false); navigate(`/forum/compose?edit=${post._id}`); }}
                    >
                      <HiOutlinePencilAlt size={16} aria-hidden="true" />
                      <span>Edit post</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="forum-menu-item forum-menu-item--danger"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(true);
                        requestAnimationFrame(() => cancelDeleteRef.current?.focus());
                      }}
                    >
                      <HiOutlineTrash size={16} aria-hidden="true" />
                      <span>Delete post</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className="forum-menu-item"
                    onClick={() => { setMenuOpen(false); setReportOpen(true); }}
                  >
                    <HiFlag size={16} aria-hidden="true" />
                    <span>Report post</span>
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {confirmDelete ? (
        <div className="forum-post__delete-confirm" role="alert" lang="en">
          <p>Delete this post permanently?</p>
          <div className="forum-post__delete-actions">
            <button
              ref={cancelDeleteRef}
              type="button"
              className="forum-btn"
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="forum-btn forum-btn--danger"
              onClick={handleConfirmDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting…' : 'Confirm delete'}
            </button>
          </div>
        </div>
      ) : null}

      <ReportModal
        targetType="post"
        target={post._id}
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        returnFocusRef={menuTrigger}
      />
    </article>
  );
}
