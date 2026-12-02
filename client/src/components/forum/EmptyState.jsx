import { HiOutlineChatAlt2 } from 'react-icons/hi';

export default function EmptyState({ title, message, action, icon }) {
  return (
    <div className="forum-empty">
      <div className="forum-empty__icon" aria-hidden="true">
        {icon || <HiOutlineChatAlt2 size={24} />}
      </div>
      <h3>{title}</h3>
      {message ? <p>{message}</p> : null}
      {action ? <div className="forum-empty__action">{action}</div> : null}
    </div>
  );
}
