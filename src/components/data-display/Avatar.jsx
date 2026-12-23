import { useState } from 'react';
import './dataDisplay.css';
function getInitials(name) {
    if (!name)
        return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
export function Avatar({ src, name, size = 'md', shape = 'circle', status, theme, className = '', style, onClick, alt, }) {
    const [hasError, setHasError] = useState(false);
    const trimmedSrc = src?.trim();
    const avatarStyle = {
        ...style,
        ...(theme ? { background: theme } : {}),
        ...(onClick ? { cursor: 'pointer' } : {}),
    };
    return (<div className={`app-avatar-wrap ${className}`} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}>
      <div className={`app-avatar app-avatar--${size} app-avatar--${shape}`} style={avatarStyle} title={name}>
        {trimmedSrc && !hasError ? (<img src={trimmedSrc} alt={alt || name || 'Avatar'} onError={() => setHasError(true)}/>) : (<span>{getInitials(name)}</span>)}
      </div>

      {status && (<span className={`app-avatar__status-dot app-avatar__status-dot--${status}`} aria-label={`Status: ${status}`}/>)}
    </div>);
}
